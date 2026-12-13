#include "vod.hpp"
#include "phone.hpp"
#include "activity.hpp"
#include <memory>

namespace yc {
namespace {
constexpr auto PairingHash = "browser_chat_pairing_hash";
constexpr auto CreatorGroups = "browser_chat_creator_groups";
constexpr int MaxBrowserChats = 8;

QString hashCode(const QString &code) {
    return QString::fromLatin1(QCryptographicHash::hash(code.toLatin1(), QCryptographicHash::Sha256).toHex());
}

bool youtubeChannel(const QString &id) {
    static const QRegularExpression pattern("^UC[A-Za-z0-9_-]{22}$");
    return pattern.match(id).hasMatch();
}

QString streamKey(const QString &platform, const QString &id) {
    return platform == "youtube" ? id : platform + ':' + id;
}

QString creatorKey(Source *source) {
    if (!source) return {};
    if (source->platform != "youtube") return source->key;
    return youtubeChannel(source->room()) ? "youtube:" + source->room() : QString();
}

QUrl streamUrl(const QString &platform, const QString &id) {
    if (platform == "youtube") return QUrl("https://www.youtube.com/watch?v=" + id);
    if (platform == "twitch") return QUrl("https://www.twitch.tv/" + id);
    if (platform == "kick") return QUrl("https://kick.com/" + id);
    return {};
}

QJsonObject streamDetails(const QJsonObject &header) {
    QJsonObject details{{"category", header["category"]}, {"started", header["started_at"]}};
    if (header["viewers"].isDouble() && header["viewers"].toDouble() >= 0) details["viewers"] = header["viewers"];
    if (header["live"].isBool()) details["live"] = header["live"];
    return details;
}

void sendReply(QPointer<QWebSocket> socket, int tab, const QString &session, int request, int status, const QJsonObject &body) {
    if (!socket || socket->state() != QAbstractSocket::ConnectedState) return;
    if (socket->bytesToWrite() > 2 * 1024 * 1024) { socket->abort(); return; }
    const QJsonObject response{{"type", "browser-chat-result"}, {"tab", tab}, {"session", session},
                               {"request", request}, {"status", status}, {"body", body}};
    socket->sendTextMessage(QString::fromUtf8(QJsonDocument(response).toJson(QJsonDocument::Compact)));
}

QJsonObject browserAlertIcons() {
    static const auto images = [] {
        QJsonObject icons;
        for (const auto &kind : QStringList{"prime", "subscription", "reward", "money", "gift", "bits", "other"}) {
            QByteArray bytes;
            QBuffer buffer(&bytes);
            buffer.open(QIODevice::WriteOnly);
            if (alertIcon(kind).save(&buffer, "PNG"))
                icons[kind] = "data:image/png;base64," + QString::fromLatin1(bytes.toBase64());
        }
        return icons;
    }();
    return images;
}

QJsonObject browserRoleIcons() {
    static const auto images = [] {
        QJsonObject icons;
        for (const auto &role : QStringList{"owner", "moderator", "subscriber", "vip", "verified", "og", "kick-verified", "kick-staff"}) {
            QByteArray bytes;
            QBuffer buffer(&bytes);
            buffer.open(QIODevice::WriteOnly);
            if (roleBadge(role, 32).save(&buffer, "PNG"))
                icons[role] = "data:image/png;base64," + QString::fromLatin1(bytes.toBase64());
        }
        return icons;
    }();
    return images;
}
}

class BrowserChat : public QObject {
  public:
    BrowserChat(VodBridge *bridge, QString player, QString session, QString hash, const QJsonObject &identity,
                const QUrl &replayUrl = {}, bool websiteAnchor = false)
        : QObject(bridge), bridge(bridge), player(std::move(player)), session(std::move(session)), hash(std::move(hash)),
          pane(bridge->hub, {}), chat(bridge->hub), identity(identity), replayUrl(replayUrl), replay(!replayUrl.isEmpty()),
          websiteAnchor(websiteAnchor && !replay) {
        chat.pane = &pane;
        chat.sessions["browser"] = {std::numeric_limits<qint64>::max()};
        if (replay) {
            anchor = bridge->hub->vodSource(replayUrl, this->session);
            if (anchor) pane.setSources({anchor});
            return;
        }
        updateRoster();
        refresh.setInterval(15000);
        connect(&refresh, &QTimer::timeout, this, [this] { maintain(); });
        refresh.start();
    }

    VodBridge *bridge;
    QString player, session, hash;
    Pane pane;
    PhoneServer chat;
    QJsonObject identity;
    const QUrl replayUrl;
    const bool replay;
    const bool websiteAnchor;
    QPointer<Source> anchor;
    QHash<QString, QPointer<Source>> related;
    QHash<QString, QJsonObject> creatorHeaders;
    QHash<QString, QSharedPointer<UnlockedEmotes>> subscriberEmotes;
    QMap<QString, QJsonObject> suggestions;
    QHash<QString, qint64> suggestionTimes;
    QStringList checkedLinks;
    QTimer refresh;
    qint64 nextRefresh = 0, lastState = 0;
    bool searched = false, searching = false, engagementPending = false;

    QString anchorCreator() const {
        if (!websiteAnchor) return creatorKey(anchor);
        const auto platform = str(identity["platform"]);
        if (platform != "youtube") return streamKey(platform, str(identity["id"]));
        const auto channel = str(bridge->liveItems.value(player)["channel_id"]);
        return youtubeChannel(channel) ? "youtube:" + channel : QString();
    }

    QStringList members() const {
        const auto key = anchorCreator();
        if (key.isEmpty()) return {};
        for (const auto &group : bridge->hub->cfg->data[CreatorGroups].toArray()) {
            QStringList ids;
            for (const auto &id : group.toArray()) if (!str(id).isEmpty()) ids << str(id);
            if (ids.contains(key)) return ids;
        }
        return {key};
    }

    bool setLink(const QString &key, bool add) {
        const auto creator = anchorCreator();
        if (creator.isEmpty() || key == creator || key.isEmpty()) return false;
        const auto membersBefore = members();
        if ((!add && !membersBefore.contains(key)) || (add && !suggestions.contains(key))) return false;
        const auto previous = bridge->hub->cfg->data[CreatorGroups].toArray();
        QJsonArray groups;
        auto group = membersBefore;
        for (const auto &entry : previous) {
            const auto ids = entry.toArray();
            if (ids.contains(creator)) continue;
            if (add && ids.contains(key)) {
                for (const auto &id : ids) if (!group.contains(str(id))) group.append(str(id));
            } else groups.append(ids);
        }
        if (add && !group.contains(key)) group.append(key);
        if (!add) group.removeAll(key);
        if (group.size() > 8 || groups.size() >= 300) return false;
        if (group.size() > 1) groups.append(QJsonArray::fromStringList(group));
        bridge->hub->cfg->data[CreatorGroups] = groups;
        bridge->hub->cfg->save();
        const auto match = suggestions.value(key);
        if (add && QDateTime::currentMSecsSinceEpoch() - suggestionTimes.value(key) < 90000) {
            const auto platform = str(match["platform"]), id = str(match["id"]);
            const auto stream = streamKey(platform, id);
            if (related.size() < 12 && !related.contains(stream))
                related[stream] = bridge->hub->source(platform, id);
        }
        nextRefresh = 0;
        maintain();
        return true;
    }

    void updateRoster() {
        if (!websiteAnchor && !anchor && bridge->liveItems.contains(player)) {
            anchor = bridge->hub->source(str(identity["platform"]), str(identity["id"]));
            bridge->refreshBrowserPanels(anchor->platform, anchor->id);
        }
        QList<Source *> active;
        // The watched player's live badge can arrive before Twitch's channel header.
        const bool watchedTwitchLive = anchor && anchor->platform == "twitch" && bridge->liveItems.contains(player);
        if ((websiteAnchor && bridge->livePlayers.contains(player)) ||
            (anchor && !anchor->closed && (anchor->header.value("live").toBool() || watchedTwitchLive))) {
            if (anchor) active << anchor;
            const auto linked = members();
            auto keys = related.keys();
            keys.sort();
            for (const auto &key : keys) {
                const auto source = related.value(key);
                if (!source || source->closed || !linked.contains(creatorKey(source))) continue;
                const auto live = source->header.value("live");
                if (live.isBool() && !live.toBool()) {
                    auto &header = creatorHeaders[creatorKey(source)];
                    header["live"] = false;
                    for (const auto &field : {"channel", "title", "category", "avatar"})
                        if (!str(source->header.value(field)).isEmpty()) header[field] = source->header.value(field);
                } else active << source;
            }
        }
        if (active.size() == pane.sources.size() && std::equal(active.begin(), active.end(), pane.sources.begin())) return;
        pane.setSources(active);
        emit bridge->browserChatSourcesChanged();
    }

    void refreshLinks(bool force = false) {
        const auto linked = members();
        for (auto it = creatorHeaders.begin(); it != creatorHeaders.end();) {
            if (!linked.contains(it.key())) it = creatorHeaders.erase(it);
            else ++it;
        }
        const auto keys = related.keys();
        for (const auto &key : keys) {
            const auto source = related.value(key);
            if (source && linked.contains(creatorKey(source)) && source->header.value("live") == QJsonValue(false))
                creatorHeaders[creatorKey(source)] = source->header;
            if (!source || source->closed || source->header.value("live") == QJsonValue(false) ||
                (!creatorKey(source).isEmpty() && !linked.contains(creatorKey(source)))) related.remove(key);
        }
        const auto creator = anchorCreator();
        for (const auto &key : linked) {
            const auto platform = key.section(':', 0, 0), id = key.section(':', 1);
            if (key == creator && (!websiteAnchor || platform == "youtube")) continue;
            if (platform == "youtube" && !youtubeChannel(id)) continue;
            const auto identity = VodBridge::identifyLive(streamUrl(platform, platform == "youtube" ? "00000000000" : id));
            if (str(identity["platform"]) != platform) continue;
            bridge->hub->similarLive(platform == "youtube" ? "youtube_channel" : platform, id,
                [self = QPointer<BrowserChat>(this), key, id, platform](QJsonArray matches, bool failed, QJsonObject header) {
                    if (failed || !self || !self->members().contains(key)) return;
                    auto &saved = self->creatorHeaders[key];
                    for (auto it = header.begin(); it != header.end(); ++it) {
                        const auto value = it.value();
                        if (!value.isNull() && (!value.isString() || !value.toString().isEmpty())) saved[it.key()] = value;
                    }
                    saved["live"] = !matches.isEmpty();
                    if (key == self->anchorCreator()) return;
                    const auto before = self->related;
                    QSet<QString> current;
                    for (const auto &match : matches) {
                        const auto row = match.toObject();
                        if (platform == "youtube" && str(row["channel_id"]) != id) continue;
                        const auto video = str(row["id"]);
                        const auto identity = VodBridge::identifyLive(streamUrl(platform, video));
                        if (str(identity["id"]) != video || video.isEmpty()) continue;
                        const auto stream = streamKey(platform, video);
                        if (stream == streamKey(str(self->identity["platform"]), str(self->identity["id"]))) continue;
                        if (self->related.size() >= 12 && !self->related.contains(stream)) continue;
                        current.insert(stream);
                        auto *source = self->bridge->hub->source(platform, video);
                        for (auto it = saved.constBegin(); it != saved.constEnd(); ++it) {
                            const auto value = source->header.value(it.key());
                            if (value.isNull() || value.isUndefined() || (value.isString() && value.toString().isEmpty()))
                                source->header[it.key()] = it.value();
                        }
                        if (platform == "youtube" && !youtubeChannel(source->room())) source->header["channel_id"] = id;
                        self->related[stream] = source;
                    }
                    for (const auto &stream : before.keys()) {
                        if (creatorKey(self->related.value(stream)) == key && !current.contains(stream))
                            self->related.remove(stream);
                    }
                    self->updateRoster();
                    if (self->related != before) emit self->bridge->browserChatSourcesChanged();
                }, force);
        }
        updateRoster();
        emit bridge->browserChatSourcesChanged();
    }

    void discover(bool force = false) {
        if (searching || anchorCreator().isEmpty()) return;
        const auto platform = str(identity["platform"]);
        const auto name = platform == "youtube"
            ? str(websiteAnchor ? bridge->liveItems.value(player)["name"] : anchor->header["channel"])
            : str(identity["id"]);
        auto requests = similarChannelLookups(platform, name);
        searched = true;
        if (requests.isEmpty()) return;
        searching = true;
        for (auto it = suggestionTimes.begin(); it != suggestionTimes.end();) {
            if (QDateTime::currentMSecsSinceEpoch() - it.value() < 90000) { ++it; continue; }
            suggestions.remove(it.key());
            it = suggestionTimes.erase(it);
        }
        const auto self = QPointer<BrowserChat>(this);
        bridge->hub->scanSimilarLive(std::move(requests), [self] { return bool(self); },
            [self](QString platform, QString candidate, QJsonArray matches, bool failed) {
                if (!self) return;
                QSet<QString> found;
                for (const auto &match : matches) {
                    auto row = match.toObject();
                    const auto id = str(row["id"]);
                    const auto url = streamUrl(platform, id);
                    const auto stable = platform == "youtube" ? str(row["channel_id"]) : id;
                    if (stable.isEmpty() || id.isEmpty() || str(VodBridge::identifyLive(url)["id"]) != id ||
                        (platform == "youtube" && !youtubeChannel(stable))) continue;
                    const auto key = platform + ':' + stable;
                    found.insert(key);
                    if (self->suggestions.size() < 24 || self->suggestions.contains(key)) {
                        row["key"] = key;
                        row["platform"] = platform;
                        row["candidate"] = candidate;
                        const auto channelName = str(row["channel_name"]);
                        row["name"] = channelName.isEmpty() ? candidate : channelName;
                        row["url"] = url.toString();
                        self->suggestions.insert(key, row);
                        self->suggestionTimes.insert(key, QDateTime::currentMSecsSinceEpoch());
                    }
                }
                if (failed) return;
                for (auto it = self->suggestions.begin(); it != self->suggestions.end();) {
                    if (it.value()["platform"] == platform && it.value()["candidate"] == candidate && !found.contains(it.key())) {
                        self->suggestionTimes.remove(it.key());
                        it = self->suggestions.erase(it);
                    } else ++it;
                }
            }, [self] { if (self) self->searching = false; }, nullptr, force);
    }

    void maintain() {
        if (replay) return;
        updateRoster();
        if ((!websiteAnchor && pane.sources.isEmpty()) || anchorCreator().isEmpty()) return;
        const auto now = QDateTime::currentMSecsSinceEpoch();
        const auto linked = members();
        if (nextRefresh <= now || checkedLinks != linked) {
            checkedLinks = linked;
            nextRefresh = now + 60000;
            refreshLinks();
        }
        if (!searched) discover();
    }

    QJsonObject state(const QUrl &url) {
        maintain();
        const QUrlQuery args(url);
        auto data = chat.state(qMax(qint64(0), args.queryItemValue("after").toLongLong()), args.queryItemValue("revision").toUInt());
        auto sources = data["sources"].toArray();
        for (auto index = 0; index < sources.size(); ++index) {
            auto row = sources[index].toObject();
            auto *source = chat.allowedSource(str(row["key"]));
            if (!source) continue;
            row["url"] = (replay ? source->vodUrl : streamUrl(source->platform, source->id)).toString();
            row["creator"] = replay ? QString() : creatorKey(source);
            row["headerText"] = paneStreamTitle(source, *bridge->hub->cfg);
            if (!replay) row["stream"] = streamDetails(source->header);
            if (replay) row["modes"] = source->header["vod_status"];
            if (source->platform == "twitch" && str(bridge->hub->accounts->twitch["access_token"]).isEmpty())
                row["readOnly"] = true;
            if (source->platform == "twitch") row["subscriberEmotes"] = bridge->hub->accounts->twitchAllows({"user:read:emotes"});
            sources[index] = row;
        }
        data["sources"] = sources;
        data["anchor"] = replay ? QString() : anchorCreator();
        data["subscriberEmotes"] = identity["platform"] == "twitch" && bridge->hub->accounts->twitchAllows({"user:read:emotes"});
        data["live"] = !replay && (websiteAnchor ? bridge->liveItems.contains(player) : !sources.isEmpty());
        data["replay"] = replay;
        data["ready"] = replay ? bool(anchor && anchor->vodReplay && anchor->vodReplay->announced) : data["live"].toBool();
        const auto appearance = bridge->hub->cfg->appearance();
        QJsonObject display;
        for (const auto &key : QStringList{"message_font_size", "username_font_size", "timestamp_font_size",
                                          "emote_size", "badge_size", "show_timestamps", "alternate_rows", "compact_spacing",
                                          "header_viewers", "header_duration", "header_category", "header_title",
                                          "time_format", "date_format", "scroll_multiplier"})
            if (appearance.contains(key)) display[key] = appearance.value(key);
        data["appearance"] = display;
        if (replay) return data;
        data["searching"] = searching;
        data["linked"] = QJsonArray::fromStringList(members());
        QJsonArray headers;
        for (const auto &key : members()) {
            const auto header = creatorHeaders.value(key);
            if (header.isEmpty()) continue;
            const auto platform = key.section(':', 0, 0), id = key.section(':', 1);
            const auto avatar = str(header["avatar"]);
            const auto name = str(header["channel"]);
            headers.append(QJsonObject{{"key", key}, {"creator", key}, {"platform", platform},
                                      {"name", name.isEmpty() ? id : name}, {"title", header["title"]},
                                      {"avatar", Images::allowed(QUrl(avatar)) ? avatar : QString()},
                                      {"stream", streamDetails(header)}});
        }
        data["channelHeaders"] = headers;
        QJsonArray matches, panels;
        const auto linked = members();
        for (const auto &match : std::as_const(suggestions))
            if (!linked.contains(str(match["key"]))) matches.append(match);
        data["matches"] = matches;
        for (auto source : pane.sources) if (source) {
            auto add = [&](const QString &kind, QJsonObject panel, const QJsonObject &control = {}) {
                if (str(panel["text"]).isEmpty()) return;
                panel["kind"] = kind;
                panel["source"] = source->key;
                if (kind == "pin") {
                    if (panel["native_emotes"].toArray().isEmpty() && panel["text"] == source->browserPinned["text"])
                        panel["native_emotes"] = source->browserPinned["native_emotes"];
                    auto message = Message::fromJson(panel);
                    message.source = source->key;
                    panel["body"] = chat.renderMessage(message);
                } else if (kind == "poll" || kind == "prediction") {
                    if (str(panel["text"]).simplified() == str(control["text"]) && !panel["ended"].toBool()) {
                        panel["state"] = control["state"];
                        panel["choices"] = control["choices"];
                    } else {
                        panel.remove("choices");
                        panel.remove("state");
                    }
                }
                panel.remove("native_emotes");
                panels.append(panel);
            };
            add("pin", source->pinned.isEmpty() ? source->browserPinned : source->pinned);
            add("poll", source->activePoll.isEmpty() ? source->browserPoll : source->activePoll, source->browserPoll);
            if (source->platform == "twitch") {
                add("prediction", source->activePrediction.isEmpty() ? source->browserPrediction : source->activePrediction, source->browserPrediction);
                auto hype = source->browserHype;
                if (hype["kind"] == "golden_kappa") hype["golden"] = true;
                add("hype", hype);
            }
        }
        data["panels"] = panels;
        return data;
    }

    void emotes(const QUrlQuery &query, PhoneServer::ChatReply done) {
        const auto key = query.queryItemValue("source"), group = query.queryItemValue("group");
        const bool site = websiteAnchor && key == streamKey(str(identity["platform"]), str(identity["id"]));
        auto *source = chat.allowedSource(key);
        if (!source && !site) { done(400, {{"error", "Invalid channel."}}); return; }
        auto *hub = bridge->hub;
        if (!source) source = hub->sources.value(key);
        const auto platform = site ? str(identity["platform"]) : source->platform;
        QHash<QString, Span> catalog;
        QJsonObject result;
        if (group == "subs" && platform == "twitch" && hub->accounts->twitchAllows({"user:read:emotes"})) {
            auto &set = subscriberEmotes[key];
            if (!set) set = QSharedPointer<UnlockedEmotes>::create();
            const auto user = str(hub->accounts->twitch["user_id"]);
            if (!user.isEmpty() && (set->user != user || (query.queryItemValue("refresh") == "1" && !set->loading))) {
                set->items.clear();
                set->error.clear();
                set->loading = true;
                set->user = user;
                const auto room = source ? source->room() : str(creatorHeaders.value(anchorCreator())["channel_id"]);
                loadUnlockedEmotes(hub->accounts, QPointer<QObject>(this), set, room, [] {}, ++set->generation);
            }
            if (set->user == user) catalog = set->items;
            result["account"] = hub->accounts->twitch["login"];
            result["loading"] = set->loading;
            if (!set->error.isEmpty()) result["error"] = set->error;
        } else if (group == "channel") {
            if (source) catalog = source->channelEmotes;
            for (auto peer : pane.sources) if (peer && peer != source)
                for (auto it = peer->channelEmotes.cbegin(); it != peer->channelEmotes.cend(); ++it)
                    if (!catalog.contains(it.key())) catalog.insert(it.key(), it.value());
        } else if (group == "global") {
            catalog = hub->globals;
            if (source && platform == "kick")
                for (auto it = source->kickGlobalEmotes.cbegin(); it != source->kickGlobalEmotes.cend(); ++it)
                    catalog[it.key()] = it.value();
        }
        const bool explicitEmotes = hub->cfg->data["show_explicit_7tv"].toBool(true);
        QJsonArray items;
        for (const auto &emote : std::as_const(catalog)) {
            if (!explicitEmotes && emote.explicit7tv) continue;
            for (const auto &image : emote.urls) {
                if (!Images::allowed(QUrl(image))) continue;
                items.append(QJsonObject{{"name", emote.code}, {"url", image}});
                break;
            }
        }
        result["emotes"] = items;
        done(200, result);
    }

    void route(QByteArray method, const QUrl &url, const QJsonObject &body, PhoneServer::ChatReply done) {
        const auto path = url.path();
        if (!replay) updateRoster();
        if (method == "GET" && path == "/api/config") {
            done(200, {{"language", bridge->hub->cfg->language()}, {"alertIcons", browserAlertIcons()},
                       {"roleIcons", browserRoleIcons()}}); return;
        }
        if (method == "GET" && path == "/api/state") {
            const auto now = QDateTime::currentMSecsSinceEpoch();
            if (now - lastState < 200) { done(429, {{"error", "Please wait."}}); return; }
            lastState = now;
            done(200, state(url)); return;
        }
        if (method == "GET" && path == "/api/emotes" && QUrlQuery(url).hasQueryItem("group")) {
            emotes(QUrlQuery(url), done);
            return;
        }
        if (replay && method == "POST") {
            done(403, {{"error", "VOD replay is read-only."}}); return;
        }
        if (method == "GET" && path == "/api/activity") {
            QJsonArray activity;
            for (const auto &row : recentActivity(pane.sources)) {
                if (!row.source) continue;
                const auto type = str(row.event.activity["type"]);
                const bool gift = type == "gift_bundle" || type == "gift_recipient";
                QJsonArray recipients = QJsonArray::fromStringList(row.recipientNames);
                for (const auto &event : row.recipients) {
                    const auto name = str(event.activity["recipient"]);
                    recipients.append(name.isEmpty() ? activityDescription(event) : name);
                }
                activity.append(QJsonObject{{"channel", row.source->name()}, {"platform", row.source->platform},
                    {"text", activityDescription(row.event)}, {"time", bridge->hub->cfg->time(row.event.stamp)},
                    {"gift", gift}, {"recipients", recipients}});
                if (activity.size() == 250) break;
            }
            done(200, {{"activity", activity}}); return;
        }
        if (method == "POST" && path == "/api/link") {
            if ((!websiteAnchor && pane.sources.isEmpty()) || !setLink(str(body["key"]), body["add"].toBool())) {
                done(400, {{"error", "This channel is unavailable."}}); return;
            }
            done(200, {{"ok", true}}); return;
        }
        if (method == "POST" && path == "/api/discover") {
            if ((!websiteAnchor && pane.sources.isEmpty()) || anchorCreator().isEmpty()) {
                done(409, {{"error", "Waiting for channel details."}}); return;
            }
            if (!searching) {
                nextRefresh = QDateTime::currentMSecsSinceEpoch() + 60000;
                refreshLinks(true);
                discover(true);
            }
            done(200, {{"ok", true}, {"searching", searching}}); return;
        }
        if (method == "POST" && (path == "/api/vote" || path == "/api/predict" || path == "/api/open-prediction")) {
            auto *source = chat.allowedSource(str(body["source"]));
            if (!source || engagementPending) { done(403, {{"error", "This action is unavailable."}}); return; }
            if (path == "/api/open-prediction") {
                done(200, {{"ok", bridge->openTwitchPanel(source, "prediction")}}); return;
            }
            engagementPending = true;
            const auto finish = [self = QPointer<BrowserChat>(this), done](QJsonObject result, QString error) {
                if (!self) return;
                self->engagementPending = false;
                done(error.isEmpty() ? 200 : 400, error.isEmpty() ? result : QJsonObject{{"error", error}});
            };
            const auto question = str(body["question"]), choice = str(body["choice"]), label = str(body["label"]);
            if (path == "/api/vote") bridge->voteBrowserPoll(source, question, choice, label, finish);
            else bridge->placeTwitchPrediction(source, question, choice, label, body["points"].toInt(), finish);
            return;
        }
        chat.chatRequest(method, url, body, "browser", std::move(done));
    }
};

QString VodBridge::browserChatPairingCode() {
    QByteArray bytes(32, Qt::Uninitialized);
    for (auto &byte : bytes) byte = char(QRandomGenerator::system()->bounded(256));
    const auto code = QString::fromLatin1(bytes.toHex());
    hub->cfg->data[PairingHash] = hashCode(code);
    hub->cfg->save();
    closeBrowserChats();
    return code;
}

QSet<QString> VodBridge::browserChatSources() const {
    QSet<QString> keys;
    for (auto *view : browserChats) {
        if (view->anchor) keys.insert(view->anchor->key);
        for (auto source : std::as_const(view->related)) if (source) keys.insert(source->key);
    }
    return keys;
}

void VodBridge::syncBrowserChatReaders() {
    QSet<QString> logins;
    for (auto *view : browserChats) {
        for (auto source : view->pane.sources)
            if (source && !source->isVod && source->platform == "twitch") logins.insert(source->id);
    }
    hub->twitch.setBrowserLogins(std::move(logins));
}

void VodBridge::closeBrowserChat(const QString &player) {
    if (auto *view = browserChats.take(player)) {
        const auto replay = view->replay ? view->anchor : QPointer<Source>();
        delete view;
        if (replay && !replay->closed) hub->remove(replay);
        emit browserChatSourcesChanged();
    }
}

void VodBridge::closeBrowserChat(const QString &player, bool replay) {
    const auto *view = browserChats.value(player);
    if (view && view->replay == replay) closeBrowserChat(player);
}

void VodBridge::syncBrowserReplay(const QString &player, const ReplayPlayer &state, bool seek) {
    const auto *view = browserChats.value(player);
    if (!view || !view->replay || !view->anchor || view->replayUrl != state.url) return;
    auto *source = view->anchor.data();
    if (!source->header.value("vod_connected").toBool()) {
        source->header["vod_connected"] = true;
        emit source->headerChanged();
    }
    source->vodReplay->playback(state.url, state.offset, state.paused, seek);
}

void VodBridge::closeBrowserChats() {
    const auto players = browserChats.keys();
    for (const auto &player : players) closeBrowserChat(player);
}

void VodBridge::handleBrowserChat(QWebSocket *socket, const QString &client, const QJsonObject &data) {
    const int tab = data["tab"].toInt(-1), request = data["request"].toInt(-1);
    const auto session = str(data["session"]), operation = str(data["op"]);
    if (tab < 0 || request < 0 || QUuid(session).isNull()) return;
    const auto player = client + ':' + QString::number(tab);
    const auto done = [safe = QPointer<QWebSocket>(socket), tab, session, request](int status, QJsonObject body) {
        sendReply(safe, tab, session, request, status, body);
    };
    auto *view = browserChats.value(player);
    if (operation == "close") {
        if (view && view->session == session) closeBrowserChat(player);
        return;
    }
    const bool replay = data["replay"].toBool();
    const auto playback = replayPlayers.value(player);
    const auto url = replay ? playback.url : livePlayers.value(player);
    const auto identity = replay ? QJsonObject() : identifyLive(url);
    if ((replay ? VodReplay::sourceKey(url).isEmpty() : identity.isEmpty()) || url != QUrl(str(data["url"]))) {
        done(403, {{"error", "The stream changed."}}); return;
    }
    const auto hash = str(hub->cfg->data[PairingHash]);
    if (operation == "open") {
        const auto code = str(data["code"]);
        static const QRegularExpression format("^[0-9a-f]{64}$");
        if (hash.isEmpty() || !format.match(code).hasMatch() || hashCode(code) != hash) {
            done(401, {{"error", "Pair again on your PC."}}); return;
        }
        if (view) closeBrowserChat(player);
        if (browserChats.size() >= MaxBrowserChats) { done(429, {{"error", "Too many browser chats are open."}}); return; }
        auto *opened = new BrowserChat(this, player, session, hash, identity, replay ? url : QUrl(), data["websiteAnchor"].toBool());
        browserChats.insert(player, opened);
        if (replay) syncBrowserReplay(player, playback, true);
        syncBrowserChatReaders();
        done(200, {{"ok", true}});
        if (opened->websiteAnchor) opened->maintain();
        return;
    }
    if (!view || view->replay != replay || view->session != session || hash != view->hash) {
        done(401, {{"error", "Pair again on your PC."}}); return;
    }
    const auto method = str(data["method"]);
    const auto route = str(data["path"]);
    const QUrl target(route);
    if (operation != "request" || (method != "GET" && method != "POST") || route.size() > 1024 ||
        !route.startsWith("/api/") || !target.isRelative() || target.hasFragment()) {
        done(400, {{"error", "Invalid request."}}); return;
    }
    view->route(method.toLatin1(), target, data["body"].toObject(), done);
}
}
