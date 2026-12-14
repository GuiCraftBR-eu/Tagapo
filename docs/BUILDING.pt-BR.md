<p align="right">
  <a href="BUILDING.md"><img src="readme/english.svg" width="176" height="34" alt="Read in English"></a>
</p>

# Como compilar o YT-Chatterino

Abra um terminal na raiz do repositório, onde fica o arquivo `CMakeLists.txt`. Os comandos abaixo compilam o aplicativo e executam os testes.

## Pré-requisitos

- CMake 3.24 ou superior e Ninja
- Compilador compatível com C++20
- Qt 6.5 ou superior com os módulos Core, Gui, Widgets, Network, Svg e WebSockets
- Qt Test para executar os testes

Você pode compilar e executar o aplicativo sem instalar o Python.

## Windows

As versões oficiais para Windows usam o Qt 6.8.3 sem modificações e o MinGW GCC 13.1 de 64 bits.

1. Instale o Qt 6.8.3 para MinGW x64 com SVG, WebSockets e os plugins de formatos de imagem (`qtimageformats`). Instale também o MinGW 13.1 de 64 bits.
2. Adicione as pastas `bin` do Qt e do MinGW ao `PATH` e abra o PowerShell na raiz do repositório.
3. Execute os comandos abaixo. Se instalou o Qt em outra pasta, ajuste `CMAKE_PREFIX_PATH` na primeira linha.

```powershell
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=ON -DCMAKE_PREFIX_PATH=C:/Qt/6.8.3/mingw_64
cmake --build build --parallel 2
ctest --test-dir build --output-on-failure
windeployqt --release --no-opengl-sw --no-system-d3d-compiler --dir dist/YT-Chatterino build/YT-Chatterino.exe
Copy-Item build/YT-Chatterino.exe dist/YT-Chatterino/
```

Abra `dist/YT-Chatterino/YT-Chatterino.exe` para iniciar o aplicativo. Se for copiá-lo para outro computador, leve a pasta inteira com as DLLs do Qt e do GCC e mantenha os plugins nas subpastas originais. O executável já inclui o ícone e a versão do aplicativo.

Para executar os testes, use as mesmas DLLs do Qt e do compilador no `PATH`. Em um ambiente sem interface gráfica, defina `$env:QT_QPA_PLATFORM = "offscreen"` no PowerShell antes de executar o `ctest`.

## Linux (compilação para desenvolvimento)

O primeiro comando instala as dependências no Arch Linux. Em outras distribuições, use o gerenciador de pacotes da sua distribuição para instalar as dependências equivalentes. A última linha abre o aplicativo e requer uma sessão gráfica.

```sh
sudo pacman -S --needed base-devel cmake ninja qt6-base qt6-svg qt6-imageformats qt6-websockets libsecret ttf-dejavu
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=ON -DCMAKE_INSTALL_PREFIX=/usr
cmake --build build --parallel 2
QT_QPA_PLATFORM=offscreen ctest --test-dir build --output-on-failure
./build/yt-chatterino
```

As versões oficiais do aplicativo e da extensão para OBS no Linux usam Flatpak. Os manifestos ficam em `packaging/flatpak/`. Antes de cada lançamento, a integração contínua compila os dois pacotes e testa se eles iniciam. Consulte o [guia de instalação e atualização pelo Flatpak](FLATPAK-LINUX.md).

## Como testar com um perfil isolado

Inicie o aplicativo com `--profile /caminho/absoluto` para testar sem alterar seu perfil principal. O perfil de teste tem seu próprio arquivo `.ytchatterino.json` e armazena as credenciais criptografadas separadamente. Os testes usam dados simulados e dispensam tokens reais. Não inclua perfis privados nem arquivos JSON do OAuth nos commits.

## Organização do código

| Módulo | Função |
| --- | --- |
| `core` | Dados, interpretação de mensagens e configurações |
| `network` | Requisições HTTP e imagens |
| `accounts` | OAuth e armazenamento seguro de credenciais |
| `chat` | Fontes de mensagens e ações do chat |
| `view` | Exibição virtualizada do chat e painéis |
| `application` e `settings` | Janelas do aplicativo e de configurações |
| `updater` | Verificação e aplicação de atualizações |

O CMake define `APP_VERSION` com base na versão do projeto em `CMakeLists.txt`.

## Como reproduzir o teste de desempenho da versão 2.1.0

Acrescente `-DBUILD_BENCHMARKS=ON` ao comando `cmake -S . -B build` para habilitar o alvo opcional `chatterino_benchmark`. Ele usa a mesma interface e o mesmo renderizador do aplicativo, com um perfil isolado e sem acesso à rede. As versões distribuídas não incluem esse executável.

Apenas os scripts de `benchmarks/` usados na comparação com a versão 1.3.0 exigem Python com Tk. A versão 2.1.0 usa C++ e Qt. Consulte o [relatório de desempenho das versões 1.3.0 e 2.1.0](BENCHMARK-1.3.0-2.1.0.md) para ver o método, as limitações e os comandos.
