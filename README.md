# NexusVoice

App de texto, voz, câmera e tela para um grupo de amigos, no estilo do Discord.
Inclui mensagens privadas entre amigos, com envio de imagens e GIFs. Roda no
Windows como app de desktop (Tauri) e também no navegador.

- Servidor: Fastify, Socket.IO e SQLite (`apps/server`)
- Cliente: React, Vite, Tailwind e Zustand (`apps/client`)
- Voz e vídeo: LiveKit
- App de desktop: Tauri 2 (`apps/client/src-tauri`)

## Checklist da atualização 0.7.0

### Concluído

- [x] Implementações e versão `0.7.0` enviadas para `main` no commit
  [`8caa20e`](https://github.com/MaikOFC/NexusVoice/commit/8caa20e854dcc0ce2a067ad3f5763c45a8e2bd38).
- [x] Typecheck, formatação, build do cliente e verificação do app desktop
  aprovados na [CI do GitHub](https://github.com/MaikOFC/NexusVoice/actions/runs/46410520718).

### Pendente

- [ ] No computador que tem a chave original, gerar o instalador assinado e o
  `latest.json` executando `powershell -ExecutionPolicy Bypass -File scripts\publicar-app.ps1`.
- [ ] Criar a Release `v0.7.0` no GitHub e anexar os três arquivos indicados
  pelo script: instalador `.exe`, assinatura `.sig` e `latest.json`.
- [ ] Atualizar o servidor hospedado por SSH com
  `sudo bash /opt/nexusvoice/scripts/servidor/atualizar.sh`.
- [ ] Verificar o site, login e conexão de voz após a atualização do servidor.

## Rodar em desenvolvimento

```powershell
npm install
copy .env.example .env
```

Baixe o `livekit-server.exe` da [página de releases do LiveKit](https://github.com/livekit/livekit/releases)
e coloque em `tools/livekit/`. Depois, em dois terminais:

```powershell
npm run livekit
```

```powershell
npm run dev
```

Abra `http://localhost:5173`, crie uma conta e um servidor.

## App de desktop

```powershell
npm run tauri:dev
```

```powershell
npm run tauri:build
```

O `tauri:build` gera o instalador em
`apps/client/src-tauri/target/release/bundle/nsis/`.

Para compilar é preciso do [Rust](https://rustup.rs/) e de um linker de C++.
O caminho oficial é o Visual Studio Build Tools com "Desenvolvimento para
desktop com C++". Sem Visual Studio, também funciona com o
[llvm-mingw](https://github.com/mstorsjo/llvm-mingw) e o alvo
`x86_64-pc-windows-gnullvm` do Rust, apontando o linker no
`config.toml` do Cargo:

```toml
[target.x86_64-pc-windows-gnullvm]
linker = "C:/caminho/llvm-mingw/bin/x86_64-w64-mingw32-clang.exe"
```

Nesse caminho sem Visual Studio, o `.exe` precisa do `WebView2Loader.dll` na
mesma pasta (ele fica em `target/release/`). O instalador gerado pelo GitHub
usa o MSVC e não precisa disso.

Quem só quer usar o app não precisa de nada disso: basta o instalador.

O app guarda login, configurações e cache numa pasta `dados` ao lado do
`NexusVoice.exe`, então instalar em outro disco não enche o C:.

## Hospedar para os amigos

Tem dois jeitos:

- **Servidor grátis na nuvem (Oracle):** fica ligado o tempo todo, ninguém
  precisa do Radmin e dá para entrar pelo navegador com HTTPS. Um script
  instala tudo na máquina. Veja [docs/SERVIDOR-NA-NUVEM.md](docs/SERVIDOR-NA-NUVEM.md).
- **No PC de alguém, pelo Radmin VPN:** todo mundo no Radmin, quem hospeda
  roda `npm run hospedar` e os amigos colocam o IP do Radmin dessa pessoa na
  tela de login do app. Veja [docs/HOSPEDAGEM.md](docs/HOSPEDAGEM.md).

## Comandos úteis

| Comando | O que faz |
|---|---|
| `npm run typecheck` | Confere os tipos de todos os pacotes |
| `npm run format` | Formata o código com o Prettier |
| `npm run format:check` | Só confere a formatação (é o que o GitHub roda) |
| `npm run hospedar` | Sobe LiveKit e servidor para a rede do Radmin |
| `npm run firewall` | Libera as portas no firewall só para o Radmin |

A cada pull request, o GitHub roda o typecheck, a formatação, o build do
cliente e a compilação do app de desktop (`.github/workflows/ci.yml`).

As releases são assinadas para a atualização automática do app. Quem tem a
chave de assinatura sobe a versão em `apps/client/package.json`, envia a tag
(`v0.6.0`, por exemplo) e roda `scripts/publicar-app.ps1`, que gera o
instalador, a assinatura e o `latest.json` para anexar na release. O passo a
passo está em [docs/SERVIDOR-NA-NUVEM.md](docs/SERVIDOR-NA-NUVEM.md), em
"Atualizar o app de desktop".

SERVIDOR HOSPEDADO

https://nexusvoice-maik.duckdns.org/