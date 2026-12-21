# Gerador de Relatórios — Rendimentos por Imóvel

Aplicação web local conectada diretamente ao banco Firebird 2.5 (`oton.fdb`) para gerar o **Relatório de Rendimentos por Imóvel** (sem a coluna de IR Retido) agrupando todos os imóveis de cada proprietário (`TB_FORNECEDOR`).

## Como usar

1. Dê um duplo clique em **`Iniciar.bat`** (ou execute `npm start` no terminal).
2. O navegador abrirá automaticamente em **http://localhost:3000**.
3. Pesquise e selecione o **Proprietário / Locador** (por nome ou CPF/CNPJ).
4. Escolha o **Período** (ex.: `01/01/2026` a `31/12/2026`) e o **Regime de Data**:
   - **Caixa (Data Recebimento)** — padrão para declaração de IRPF/DIMOB.
   - **Competência (Vencimento)** — opcional, com filtro de somente baixados/pagos.
5. Clique em **Baixar Excel (.xlsx)** para gerar a planilha formatada (com aba de **Resumo Geral** + 1 aba por imóvel e fórmulas automáticas) ou em **Imprimir / PDF** para impressão em A4 paisagem.

## Estrutura de dados utilizada no Firebird (`oton.fdb`)

- **Proprietários:** `TB_FORNECEDOR` vinculados aos imóveis via `XX_TB_IMOVEL_FORNECEDOR` (respeitando o percentual de participação `PERCENT` em imóveis com coproprietários) e `XX_TB_IMOVEIS`.
- **Aluguéis (`Rend. Bruto`):** `TB_CONTA_RECEBER` (`ID_CTAPLA = 124`, `CC_CUSTO` vinculado a `TB_CENTRO_CUSTO.ID_IMOV`), com locatário e CPF/CNPJ via `TB_CLIENTE`, `TB_CLI_PF` e `TB_CLI_PJ`.
- **Comissão (`Valor Comissão`):** calculada sobre o rendimento bruto do proprietário conforme `XX_TB_IMOVEIS.VLRCOMI`.
- **Despesas (`Despesas`):** lançamentos em `TB_CONTA_RECEBER` no centro de custo do imóvel vinculados ao cadastro de cliente do proprietário (`TB_FORNECEDOR.ID_REF_CLI`, `ID_CTAPLA <> 124`, excluindo devolução de caução `185` por padrão — opcional na tela).
- **Saldo:** `Rend. Bruto - Valor Comissão - Despesas`.

## Configuração do banco

O caminho do arquivo `.fdb` fica salvo em `config.json` e pode ser alterado e testado a qualquer momento clicando no botão **Banco conectado** no canto superior direito da tela.
