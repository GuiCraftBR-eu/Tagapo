<p align="right">
  <a href="README.en.md"><img src="docs/readme/english.svg" width="176" height="34" alt="Read in English"></a>
</p>

<div align="center">

<h1><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/tagapo.svg">
  <img src="assets/tagapo-light.svg" width="330" alt="Tagapo">
</picture></h1>

**Twitch, YouTube e Kick em um só chat.**

[Baixar a versão mais recente][latest] · [Primeiros passos](#primeiros-passos) · [Extensão](#chat-no-navegador) · [OBS Studio](#obs-studio) · [Atalhos](#atalhos)

</div>

> **O YT-Chatterino agora se chama Tagapo.** Atualize a versão 2.7.1 pelo próprio aplicativo para manter suas contas, abas e preferências. No OBS, reinicie o programa depois que o painel baixar a atualização. A extensão do Firefox continua com a mesma identificação.
>
> Para uma instalação nova, escolha os arquivos **Tagapo** abaixo. Os arquivos com o nome antigo na página da versão atendem aos atualizadores anteriores.

Acompanhe cada canal em uma aba, divida a tela em painéis ou junte as mensagens de uma mesma live transmitida em várias plataformas. No chat misturado, você escolhe em qual canal responder.

O aplicativo tem interface em português do Brasil e inglês. Se quiser trocar o chat de um único site, pode usar **só a extensão**.

## Baixar e instalar

| Onde usar | [Versão 3.0.0][release] | Como instalar |
| --- | --- | --- |
| Windows 11 · 64 bits | [Aplicativo portátil][windows] | Extraia o ZIP inteiro. Abra `Tagapo.exe` sem movê-lo da pasta. |
| Linux · x86_64 | [Instalador Flatpak][installer] | Instale Flatpak e Python 3. Na pasta do download, execute `python3 Tagapo-Flatpak-Install.py --app`. |
| Firefox | [Extensão assinada][firefox] | Abra o arquivo `.xpi` no Firefox e confirme a instalação. A extensão recebe atualizações automáticas. |
| Chrome ou Edge | [ZIP do código-fonte][source] | Extraia o ZIP. Na página de extensões, ative o modo de desenvolvedor e carregue a pasta `browser-extension` sem compactação. |
| OBS Studio 33 ou superior | [Plugin para Windows][obs-windows] · [Instalador para Linux][installer] | Siga as [instruções do OBS](#obs-studio) antes de abrir o painel. |

**Já usa o aplicativo?** Para localizar a pasta da extensão no Chrome ou no Edge, abra **+ → Configurar extensão do navegador… → Pasta da extensão** no aplicativo. Após cada atualização, recarregue a extensão no navegador.

No Windows, clique na seta verde que aparece na barra superior quando há uma atualização disponível. Os arquivos e seus códigos de verificação SHA-256 ficam na [página da versão][release].

<details>
<summary>Instalação manual, atualizações e migração no Linux</summary>

Execute o instalador sem `sudo` para configurar as atualizações automáticas pelo systemd do usuário. A instalação manual do [pacote Flatpak][flatpak] deixa as atualizações por sua conta.

Ao migrar da versão nativa, o instalador preserva o perfil original e copia as configurações se ainda não houver um perfil Flatpak. Conecte as contas novamente. Para manter os acessos salvos, use um serviço de chaveiro compatível.

[Guia de instalação e atualização no Linux](docs/FLATPAK-LINUX.md)

</details>

## Primeiros passos

1. Pressione `Ctrl+T` ou clique em **+**. Cole o link da live ou escolha a plataforma e digite o nome do canal. No YouTube, use o identificador do canal, como `@LofiGirl`, ou cole o link do vídeo para abrir uma transmissão específica.
2. Escolha **Abas separadas**, **Lado a lado**, **Um acima do outro** ou **Chat misturado**. Se aparecerem sugestões de canais ao vivo com nomes parecidos, confira se pertencem ao mesmo criador antes de juntá-los.
3. Para enviar mensagens pelo aplicativo, conecte sua conta em **Configurações → Contas**. No chat misturado, confira o canal selecionado ao lado da caixa de mensagem antes de pressionar `Enter`.

> **Cada canal tem seu próprio rascunho.** Comece uma resposta na Twitch, mude para o YouTube e volte à Twitch. O texto, o cursor e a resposta estarão onde você os deixou. O aplicativo e a extensão mantêm os rascunhos e o histórico de envio de cada canal enquanto o painel estiver aberto.

### No dia a dia

- Passe o mouse sobre um **emote ou distintivo** para ampliá-lo. O aplicativo aceita emotes nativos, 7TV e BetterTTV.
- Clique no nome de alguém para ver o **perfil e as mensagens recentes**. Clique com o botão direito na mensagem para responder ou mencionar o autor.
- Clique com o botão direito no título da live e escolha **Atividade recente** para ver inscrições, membros, Bits e outras contribuições recebidas durante a conexão. Expanda um grupo de inscrições de presente para ver os destinatários disponíveis.
- Para **moderar**, use `Ctrl` + clique direito na mensagem. Digite `/` e pressione `Tab` para consultar os comandos. As ações dependem do seu cargo e das permissões da conta.
- Clique com o botão direito na aba, escolha **Abrir no celular** e leia o código QR. Use a mesma rede local confiável nos dois dispositivos.

## Chat no navegador

Abra uma live ou uma gravação com replay de chat e clique em **Tagapo** no painel de mensagens. Para voltar ao chat original, escolha **Chat do site** no menu do painel.

- **Troca automática** — Clique no ícone da extensão e marque **Substituir automaticamente chat ao vivo e replay de VOD**.
- **Pausa** — Passe o mouse sobre as mensagens para pausar a rolagem. Para mudar esse comportamento, abra **Aparência** no menu do chat.
- **Envio de mensagens** — A extensão usa a conta conectada no site. No YouTube, você pode conversar pelo navegador sem configurar a API do aplicativo.
- **Replay no aplicativo** — Reproduza o vídeo no navegador e selecione a gravação pelo botão **+** do aplicativo. O chat acompanha o vídeo e permite apenas a leitura.

### Misturar canais no navegador

1. No aplicativo, abra **+ → Configurar extensão do navegador…**. Clique em **Pair browser chat…** e depois em **Generate and copy code** para copiar o código de pareamento.
2. No navegador, clique no ícone da extensão, abra **Parear aplicativo para chats mistos**, cole o código e clique em **Salvar código**.
3. Mantenha o aplicativo aberto. No menu do chat da live, selecione **Chats mistos** se a opção aparecer. Abra **Canais ao vivo** para conferir as sugestões automáticas e clique em **Vincular** nos canais desejados.

Para escrever em um canal vinculado, mantenha a live dele aberta em uma aba. Para acompanhar apenas o chat da página atual, escolha **Somente este site**.

### Enquetes e previsões

Com a extensão instalada e a live aberta no navegador, você pode ver mensagens fixadas e votar em enquetes da Twitch, do YouTube e da Kick pelo aplicativo. Na Twitch, também pode acompanhar o Hype Train e participar de previsões com pontos do canal. Para votar ou fazer uma previsão, entre na conta do site e conclua as confirmações que a plataforma solicitar.

## OBS Studio

O painel reúne os chats dos seus canais no OBS Studio 33 ou superior.

- **Windows** — Feche o OBS, extraia o [ZIP do plugin][obs-windows] e coloque a pasta `yt-chatterino-obs` em `%PROGRAMDATA%\obs-studio\plugins`. Se usa o OBS portátil, coloque-a na pasta `plugins` dessa instalação.
- **Linux** — Instale o OBS Studio pelo Flathub. Na pasta do [instalador][installer], execute `python3 Tagapo-Flatpak-Install.py --obs`. Para instalar também o aplicativo, use `--both` no lugar de `--obs`. O plugin exige a edição Flatpak do OBS.

Abra o OBS e ative **Painéis → Tagapo**. Conecte as contas em **Configurações → Contas** no próprio painel. O OBS mantém os acessos separados do aplicativo. No YouTube, o canal precisa estar ao vivo para o chat aparecer.

## Atalhos

| Aplicativo e extensão | Ação |
| --- | --- |
| `Ctrl+F` | Buscar texto, nomes, `@usuários` ou códigos de emotes no chat em foco |
| `Enter` / `Shift+Enter` | Avançar ou voltar nos resultados com a busca em foco |
| `Esc` | Fechar a busca |
| `Tab` | Completar emotes ou menções |
| `↑` / `↓` | Rever mensagens enviadas no canal selecionado e voltar ao rascunho. Se houver sugestões abertas, as setas percorrem a lista |

| Apenas no aplicativo | Ação |
| --- | --- |
| `Ctrl+Shift+F` | Buscar em todos os chats |
| `Ctrl+Alt+M` | Adicionar canais ao chat misturado |
| `Ctrl+K` | Alternar rapidamente entre chats |
| `F5` / `Ctrl+F5` | Recarregar os emotes ou reconectar os canais do painel |

No navegador, a opção **Buscar mensagens** pesquisa as últimas 250 mensagens exibidas, inclusive em replays. No aplicativo, a busca usa o histórico mantido no painel.

Clique no **funil** ao lado da busca ou digite os filtros antes do texto. Para achar um link que a Ana mandou na Twitch, use `from:ana on:twitch has:link`. Para procurar alertas com a palavra “membro” no YouTube, use `on:youtube is:alert membro`. O filtro `from:` aceita o nome de usuário inteiro, com ou sem `@`. As plataformas disponíveis são `on:twitch`, `on:youtube` e `on:kick`.

## Dúvidas frequentes

**Preciso de uma chave para ler o chat do YouTube?**

A leitura pública normalmente dispensa conta e chave de API. No aplicativo, o envio e a moderação usam a API oficial do YouTube e consomem cota. Se o Google limitar a leitura pública, ative **Usar API oficial se necessário** no menu do canal. Essa opção também consome cota.

**O Google mostrou o erro 403 ao conectar minha conta. O que faço?**

Se o projeto OAuth estiver em teste, inclua a conta usada no login na lista de usuários de teste. Veja o [guia de acesso do Google](docs/GOOGLE-LOGIN.md).

**Por que o botão Tagapo não aparece na página?**

Abra o chat original e confira se ele está disponível. O botão só aparece quando o site oferece um chat ou replay compatível. No Chrome e no Edge, recarregue a extensão e a página após uma atualização.

**Por que o histórico pode estar incompleto?**

O histórico recente da Twitch depende de um serviço externo. A leitura da Kick usa uma interface pública não oficial e pode sofrer interrupções quando o site muda.

[Relate um problema][issues] informando a versão do Tagapo, o sistema, a plataforma e os passos para reproduzir a falha. Não publique tokens, códigos de pareamento ou arquivos de credenciais.

## Documentação e licenças

[Como compilar](docs/BUILDING.pt-BR.md) · [Notas das versões][releases] · [Histórico de alterações](CHANGELOG.md) · [Licenças e avisos](Licenses/NOTICE.txt)

O Tagapo é um projeto independente inspirado no Chatterino. Não tem vínculo oficial com o YouTube, o Google, a Twitch, a Amazon, a Kick ou a equipe do Chatterino. As marcas e os conteúdos de terceiros pertencem aos respectivos titulares.

[latest]: https://github.com/GuiCraftBR-eu/YT-Chatterino/releases/latest
[release]: https://github.com/GuiCraftBR-eu/YT-Chatterino/releases/tag/v3.0.0
[windows]: https://github.com/GuiCraftBR-eu/YT-Chatterino/releases/download/v3.0.0/Tagapo-Windows11-3.0.0.zip
[installer]: https://github.com/GuiCraftBR-eu/YT-Chatterino/releases/download/v3.0.0/Tagapo-Flatpak-Install.py
[flatpak]: https://github.com/GuiCraftBR-eu/YT-Chatterino/releases/download/v3.0.0/Tagapo-Linux-3.0.0.flatpak
[firefox]: https://github.com/GuiCraftBR-eu/YT-Chatterino/releases/download/v3.0.0/Tagapo-Firefox-3.0.0.xpi
[source]: https://github.com/GuiCraftBR-eu/YT-Chatterino/releases/download/v3.0.0/Tagapo-Cpp-Source-3.0.0.zip
[obs-windows]: https://github.com/GuiCraftBR-eu/YT-Chatterino/releases/download/v3.0.0/Tagapo-OBS-Windows-3.0.0.zip
[issues]: https://github.com/GuiCraftBR-eu/YT-Chatterino/issues
[releases]: https://github.com/GuiCraftBR-eu/YT-Chatterino/releases
