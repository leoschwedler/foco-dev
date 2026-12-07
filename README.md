# FocoDev

Bloqueador de distrações para devs, com visual de terminal.
Bloqueie sites por timer, por agenda semanal ou os dois. Quer desbloquear antes da hora? Acerte **50 perguntas de AI Engineering seguidas**. Errou, a contagem volta para zero.

![Página de bloqueio do FocoDev](store/captura-1-bloqueio.png)

## Recursos

- **Viu, bloqueou:** clique no ícone em qualquer site e bloqueie na hora (15 min a 24 h).
- **Um site ou todos:** regras por site e regras para a lista inteira (timer e agenda), que se somam.
- **Agenda semanal:** vários horários por dia, inclusive passando da meia-noite (ex.: seg 05:00–07:00 e 17:00–21:00).
- **Bloquear sempre**, para os sites sem perdão.
- **Abas já abertas** são bloqueadas quando um horário começa.
- **Apertar sim, afrouxar não:** durante um bloqueio dá para adicionar tempo e horários, mas não remover o site nem editar os horários existentes.
- **Quiz de desbloqueio:** 518 perguntas em português (glossário + cenários), inspiradas no [roadmap.sh/ai-engineer](https://roadmap.sh/ai-engineer). Sem repetir até passar por todas.
- **Ajude o dev cansado:** cartão de doação com QR code Pix gerado na própria extensão.
- **Privacidade:** tudo fica em `chrome.storage.local`. Sem servidor, sem conta, sem rastreamento.

## Rodar localmente

1. Abra `chrome://extensions` e ligue o **Modo do desenvolvedor**.
2. Clique em **Carregar sem compactação** e selecione a pasta [`extension/`](extension/).
3. Depois de editar algum arquivo, clique em ↻ no cartão da extensão.

## Estrutura

```
extension/                 a extensão (Manifest V3), carregada direto no Chrome
  manifest.json
  background.js            service worker: regras declarativeNetRequest, alarmes, desbloqueio
  lib.js                   lógica pura de timer, agenda, "todos os sites" e textos
  quiz.js                  sorteio das perguntas (sem repetição) e regra dos 50 acertos
  quiz-glossary.js         glossário: cada termo vira 2 perguntas
  quiz-questions-*.js      perguntas de cenário
  apoio.js                 código Pix + validação (CRC16) + QR code
  popup.* options.* blocked.* theme.css
  vendor/qrcode.mjs        qrcode-generator (MIT)
  fonts/                   JetBrains Mono (OFL)
tests/                     testes em Node (lógica da agenda e banco de perguntas)
store/                     imagens, textos e política de privacidade da Chrome Web Store
scripts/build-zip.sh       gera o pacote para enviar à loja
```

## Testes

```sh
npm test
```

Roda os testes de agenda/timer/desbloqueio e valida o banco de perguntas (tamanho, alternativas, respostas, sorteio sem repetição). Não precisa instalar dependências.

## Configurar o Pix

Em [`extension/apoio.js`](extension/apoio.js), cole o código **Pix Copia e Cola** (cobrança sem valor definido) em `PIX_COPIA_E_COLA`. O cartão de doação só aparece se o código for válido: a extensão confere o dígito verificador do padrão BR Code.

## Publicar uma nova versão

1. Aumente `"version"` em `extension/manifest.json` (ex.: `1.0.0` → `1.0.1`).
2. Gere o pacote:
   ```sh
   npm run zip
   ```
   O arquivo sai em `dist/focodev-loja.zip`, com o `manifest.json` na raiz, como a loja exige.
3. No [painel da Chrome Web Store](https://chrome.google.com/webstore/devconsole), envie o zip no item do FocoDev.

Os textos da página da loja e das justificativas de permissão estão em [`store/textos-da-loja.md`](store/textos-da-loja.md).

## Créditos

- Fonte [JetBrains Mono](https://www.jetbrains.com/lp/mono/) — SIL Open Font License.
- [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator), de Kazuhiko Arase — licença MIT.
- Tópicos das perguntas inspirados no roadmap de AI Engineer do [roadmap.sh](https://roadmap.sh/ai-engineer). As perguntas e explicações foram escritas para o FocoDev.
