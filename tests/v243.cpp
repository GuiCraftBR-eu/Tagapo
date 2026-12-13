#include "native_tests.hpp"

static void dragHeader(QWidget *handle, int pixels) {
    const QPoint start(2, 2), global = handle->mapToGlobal(start);
    QMouseEvent press(QEvent::MouseButtonPress, start, global, Qt::LeftButton, Qt::LeftButton, Qt::NoModifier);
    QApplication::sendEvent(handle, &press);
    const QPoint end = start + QPoint(0, pixels), endGlobal = global + QPoint(0, pixels);
    QMouseEvent move(QEvent::MouseMove, end, endGlobal, Qt::NoButton, Qt::LeftButton, Qt::NoModifier);
    QApplication::sendEvent(handle, &move);
    QMouseEvent release(QEvent::MouseButtonRelease, end, endGlobal, Qt::LeftButton, Qt::NoButton, Qt::NoModifier);
    QApplication::sendEvent(handle, &release);
    QCoreApplication::processEvents();
}

void NativeTests::headerDragUsesVisibleHeight() {
    twitch->header["title"] = QString("A long title with enough words to wrap. ").repeated(5);
    app->resize(440, 650);
    auto *pane = app->addWorkspace({twitch})->focusedPane.data();
    app->show(); pane->refresh(); QTest::qWait(50);
    pane->headerLines = 40; // A saved limit much larger than this particular title.
    pane->applyHeaderLineLimit(); QTest::qWait(50);
    const int lineHeight = QFontMetrics(pane->headerText->font()).lineSpacing();
    const int oldHeight = pane->headerText->height();
    const int oldFont = pane->headerText->font().pointSize();
    QVERIFY(oldHeight > 2 * lineHeight);
    dragHeader(pane->headerResize, -lineHeight);
    QVERIFY2(pane->headerText->height() < oldHeight, "One line of dragging should shrink the title immediately");
    QVERIFY(pane->headerLines < 40);
    QCOMPARE(pane->headerText->font().pointSize(), oldFont);
    const int limitedLines = pane->headerLines;
    dragHeader(pane->headerResize, lineHeight);
    QVERIFY(pane->headerLines > limitedLines);

    auto *other = app->hub.source("kick", "fixture");
    other->header = {{"channel", "Fixture"}, {"title", "Short"}};
    auto *mixed = app->addWorkspace({twitch, other})->focusedPane.data();
    mixed->headerLines = 40;
    mixed->applyHeaderLineLimit(); mixed->refresh(); QTest::qWait(50);
    const int mixedHeight = mixed->mixedTitles[0]->height();
    QVERIFY(mixedHeight > 2 * lineHeight);
    dragHeader(mixed->headerResize, -lineHeight);
    QVERIFY2(mixed->mixedTitles[0]->height() < mixedHeight, "One line of dragging should shrink the tallest mixed title");
    QVERIFY(mixed->headerLines < 40);
}

void NativeTests::compactChatStatusPresentation() {
    auto *workspace = app->addWorkspace({twitch});
    auto *pane = workspace->focusedPane.data();
    app->resize(440, 500); app->show();
    twitch->updateChatModes({{"followers", true}, {"follow_minutes", 15}, {"slow", true}, {"slow_seconds", 10}});
    pane->filter["include_terms"] = QJsonArray{"hello"}; pane->refresh(); pane->phoneButton->show();
    QTest::qWait(50);
    auto *strip = pane->findChild<QWidget *>("chat-status-strip");
    QVERIFY(strip && !pane->findChild<QLabel *>("chat-modes-caption"));
    QVERIFY(pane->chatModesLabel->text().contains("Followers only"));
    QVERIFY(pane->filterButton->isVisible() && pane->phoneButton->isVisible());
    QVERIFY(pane->chatModesLabel->isVisible());
    QVERIFY(pane->chatModesLabel->geometry().right() < pane->filterButton->geometry().left());
    const auto background = strip->grab().toImage().pixelColor(1, 1);
    QCOMPARE(background.red(), background.green());
    QCOMPARE(background.green(), background.blue());

    auto *kick = app->hub.source("kick", "statusfixture");
    auto *youtube = app->hub.source("youtube", "abcdefghijk");
    pane->setSources({twitch, kick, youtube});
    pane->filter["include_terms"] = QJsonArray{"hello"};
    pane->refresh();
    pane->phoneButton->show();
    QTest::qWait(30);
    const int lineHeight = QFontMetrics(pane->chatModesLabel->font()).lineSpacing();
    const int fullHeight = pane->chatModesLabel->height();
    const auto fullText = pane->chatModesLabel->text();
    QCOMPARE(fullText.count('\n'), 2);
    QVERIFY(fullHeight > 2 * lineHeight);
    dragHeader(pane->chatModesResize, -lineHeight);
    QVERIFY(pane->chatModesLabel->height() < fullHeight);
    QVERIFY(pane->chatModesLabel->isVisible());
    dragHeader(pane->chatModesResize, -pane->chatModesLabel->height() - lineHeight);
    QVERIFY(!pane->chatModesLabel->isVisible() && pane->chatModesResize->isVisible());
    QVERIFY(pane->filterButton->isVisible());
    QVERIFY(pane->phoneButton->isVisible());
    const auto saved = pane->serialize();
    QCOMPARE(saved["chat_mode_lines"].toInt(), 0);
    QTest::keyClick(pane->chatModesResize, Qt::Key_Down);
    QCOMPARE(pane->chatModeLines, 1);
    QVERIFY(pane->chatModesLabel->isVisible());
    QTest::mouseDClick(pane->chatModesResize, Qt::LeftButton);
    QCOMPARE(pane->chatModeLines, -1);
    QCOMPARE(pane->chatModesLabel->text(), fullText);
    QTRY_COMPARE(pane->chatModesLabel->height(), fullHeight);
    auto *restored = qobject_cast<Pane *>(workspace->restoreNode(saved, 0));
    QVERIFY(restored);
    QCOMPARE(restored->chatModeLines, 0);
    QVERIFY(restored->chatModesLabel->isHidden());
    restored->deleteLater();
}

void NativeTests::desktopProfileBadgeImages() {
    const QString moderatorUrl = "https://static-cdn.jtvnw.net/profile-badge/moderator.png";
    const QString subscriberUrl = "https://static-cdn.jtvnw.net/profile-badge/subscriber.png";
    const auto cacheBadge = [this](const QString &url, const QColor &color) {
        auto entry = QSharedPointer<Images::Entry>::create();
        entry->image = QImage(36, 36, QImage::Format_ARGB32);
        entry->image.fill(color);
        app->images.cache[url] = entry;
    };
    const QColor moderatorColor("#21e8af"), subscriberColor("#db4a09");
    cacheBadge(moderatorUrl, moderatorColor);
    twitch->badges["moderator/1"] = Badge{"moderator", "1", "Moderator", "moderator", {moderatorUrl}};
    twitch->badges["subscriber/66"] = Badge{"subscriber", "66", "5.5-Year Subscriber", "subscriber", {subscriberUrl}};
    Message selected;
    selected.name = "Viewer";
    selected.login = "viewer";
    selected.uid = "42";
    selected.source = twitch->key;
    selected.badgeInfo = "subscriber/95";
    selected.badges = {Badge{"moderator", "1", "[MODERATOR]", "moderator", {}},
                       Badge{"subscriber", "66", "[SUBSCRIBER]", "subscriber", {}}};
    auto *pane = app->addWorkspace({twitch})->focusedPane.data();
    app->show();
    app->showUser(pane, twitch, selected);
    auto *badges = app->findChild<QLabel *>("user-card-badges");
    QVERIFY(badges);
    QCOMPARE(badges->accessibleName(), "Moderator · 5.5-Year Subscriber · Subscribed for 95 months");
    const auto hasColor = [badges](const QColor &wanted) {
        const auto painted = badges->grab().toImage();
        for (int y = 0; y < painted.height(); ++y)
            for (int x = 0; x < painted.width(); ++x)
                if (painted.pixelColor(x, y) == wanted) return true;
        return false;
    };
    QTRY_VERIFY(hasColor(moderatorColor));
    QVERIFY(!hasColor(subscriberColor));
    cacheBadge(subscriberUrl, subscriberColor);
    emit app->images.ready(subscriberUrl);
    QTRY_VERIFY(hasColor(subscriberColor));
}
