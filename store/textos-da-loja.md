# Textos da Chrome Web Store

## Resumo (vem do `manifest.json`)

Bloqueie sites com timer e agenda semanal. Para desbloquear, acerte 50 perguntas de AI Engineering seguidas.

## Descrição

```
FocoDev bloqueia os sites que roubam seu foco, e só deixa você desistir se provar que sabe AI Engineering.

• Viu, bloqueou: clique no ícone em qualquer site e bloqueie na hora
• Um site ou todos: timer de 15 minutos a 24 horas, ou a lista inteira de uma vez
• Agenda semanal por site ou para todos: por exemplo, seg a sex das 9h às 18h
• Bloquear sempre, para os sites sem perdão
• Abas já abertas também são bloqueadas quando o horário começa

Quer desbloquear antes da hora? Acerte 50 perguntas de AI Engineering seguidas, sorteadas de um banco com mais de 500, inspirado no roadmap de AI Engineer do roadmap.sh. Errou, a contagem volta pro zero.

Visual de terminal, sem conta, sem anúncios, sem rastreamento: nada sai do seu navegador.
```

- Categoria: Produtividade
- Idioma: Português (Brasil)
- Imagens: `icone-loja-128.png`, `captura-1` a `captura-4` (1280x800), `bloco-promocional-440x280.png`

## Aba Privacy

**Finalidade única**

Bloquear temporariamente, por timer ou agenda semanal, os sites escolhidos pelo usuário.

**Justificativas das permissões**

- **declarativeNetRequest:** Redireciona os sites que o usuário escolheu bloquear para a página de bloqueio da extensão enquanto o timer ou um horário da agenda está ativo. As regras são criadas apenas a partir da lista do usuário.
- **Host permission (`<all_urls>`):** O redirecionamento via declarativeNetRequest exige permissão de host para o site bloqueado, e o usuário pode adicionar qualquer site. Também é usada para levar à página de bloqueio as abas que já estavam abertas num site quando o bloqueio dele começa. Nenhum conteúdo de página é lido e nada é transmitido.
- **storage:** Guarda localmente a lista de sites, os horários da agenda (de cada site e de todos os sites), os timers, até quando um site foi desbloqueado e quais perguntas do quiz já apareceram.
- **alarms:** Liga e desliga os bloqueios nos horários da agenda semanal e no fim de cada timer.
- **notifications:** Avisa o usuário quando o bloqueio de um site termina.

**Código remoto:** No, I am not using remote code (a biblioteca de QR code vai dentro do pacote).

**Uso de dados:** marcar "Web history" e as três declarações de conformidade.

**Política de privacidade:** link público da página `politica-de-privacidade.html` (publicada como página).
