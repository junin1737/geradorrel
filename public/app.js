(() => {
  const state = {
    owners: [],
    filteredOwners: [],
    selectedOwner: null,
    activeIndex: -1,
    currentReport: null,
    mode: 'single', // 'single' | 'all'
  };

  // DOM Elements
  const el = {
    agencyName: document.getElementById('agencyName'),
    statusDot: document.getElementById('statusDot'),
    statusText: document.getElementById('statusText'),
    btnDbConfig: document.getElementById('btnDbConfig'),
    btnUpdate: document.getElementById('btnUpdate'),
    btnExcel: document.getElementById('btnExcel'),
    btnPdf: document.getElementById('btnPdf'),
    btnPrint: document.getElementById('btnPrint'),
    btnGerar: document.getElementById('btnGerar'),
    btnGerarTodos: document.getElementById('btnGerarTodos'),

    ownerSearch: document.getElementById('ownerSearch'),
    btnClearOwner: document.getElementById('btnClearOwner'),
    ownerDropdown: document.getElementById('ownerDropdown'),
    dataInicio: document.getElementById('dataInicio'),
    dataFim: document.getElementById('dataFim'),
    regime: document.getElementById('regime'),
    somentePagos: document.getElementById('somentePagos'),
    wrapSomentePagos: document.getElementById('wrapSomentePagos'),
    incluirCaucao: document.getElementById('incluirCaucao'),
    somenteComMovimento: document.getElementById('somenteComMovimento'),

    emptyState: document.getElementById('emptyState'),
    loadingState: document.getElementById('loadingState'),
    errorState: document.getElementById('errorState'),
    summarySection: document.getElementById('summarySection'),
    summaryOwnerName: document.getElementById('summaryOwnerName'),
    propertyNavPills: document.getElementById('propertyNavPills'),
    kpiImoveis: document.getElementById('kpiImoveis'),
    kpiBruto: document.getElementById('kpiBruto'),
    kpiComissao: document.getElementById('kpiComissao'),
    kpiDespesas: document.getElementById('kpiDespesas'),
    kpiSaldo: document.getElementById('kpiSaldo'),
    reportsContainer: document.getElementById('reportsContainer'),

    expenseModal: document.getElementById('expenseModal'),
    expenseModalTitle: document.getElementById('expenseModalTitle'),
    expenseModalBody: document.getElementById('expenseModalBody'),
    btnCloseExpenseModal: document.getElementById('btnCloseExpenseModal'),

    configModal: document.getElementById('configModal'),
    configForm: document.getElementById('configForm'),
    cfgDatabase: document.getElementById('cfgDatabase'),
    cfgHost: document.getElementById('cfgHost'),
    cfgPort: document.getElementById('cfgPort'),
    cfgUser: document.getElementById('cfgUser'),
    cfgPassword: document.getElementById('cfgPassword'),
    configMsg: document.getElementById('configMsg'),
    btnCloseConfigModal: document.getElementById('btnCloseConfigModal'),
    btnCancelConfig: document.getElementById('btnCancelConfig'),
    btnSaveConfig: document.getElementById('btnSaveConfig'),

    updateModal: document.getElementById('updateModal'),
    updateStatusText: document.getElementById('updateStatusText'),
    updateProgressWrap: document.getElementById('updateProgressWrap'),
    updateProgressFill: document.getElementById('updateProgressFill'),
    updateProgressLabel: document.getElementById('updateProgressLabel'),
    updateNotes: document.getElementById('updateNotes'),
    btnCloseUpdateModal: document.getElementById('btnCloseUpdateModal'),
    btnCloseUpdateFooter: document.getElementById('btnCloseUpdateFooter'),
    btnInstallUpdate: document.getElementById('btnInstallUpdate'),
  };

  const electronAPI = window.electronAPI || null;
  if (electronAPI?.isElectron && el.btnPdf) {
    el.btnPdf.hidden = false;
  }

  function formatBRL(val) {
    const num = Number(val) || 0;
    return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normalizeText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function showError(msg) {
    if (!msg) {
      el.errorState.hidden = true;
      el.errorState.textContent = '';
    } else {
      el.errorState.hidden = false;
      el.errorState.textContent = msg;
    }
  }

  async function checkHealth() {
    try {
      const res = await fetch('/api/health');
      const data = await res.json();
      if (data.ok) {
        el.statusDot.className = 'status-dot ok';
        el.statusText.textContent = 'Banco conectado';
        if (data.agency?.nome) {
          el.agencyName.textContent = `${data.agency.nome} — Rendimentos por Imóvel`;
        }
        return true;
      }
      throw new Error(data.error || 'Falha na conexão');
    } catch (err) {
      el.statusDot.className = 'status-dot err';
      el.statusText.textContent = 'Erro na conexão';
      showError(`Não foi possível conectar ao banco Firebird: ${err.message}`);
      return false;
    }
  }

  async function loadOwners() {
    try {
      const res = await fetch('/api/owners');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar proprietários');
      state.owners = data.owners || [];
      state.filteredOwners = state.owners;
    } catch (err) {
      showError(`Erro ao carregar lista de fornecedores/proprietários: ${err.message}`);
    }
  }

  function renderDropdown() {
    const list = state.filteredOwners;
    if (!list.length) {
      el.ownerDropdown.innerHTML = '<div class="combobox-empty">Nenhum proprietário encontrado.</div>';
      el.ownerDropdown.hidden = false;
      return;
    }

    el.ownerDropdown.innerHTML = list
      .slice(0, 60)
      .map((o, idx) => {
        const badgeText = o.qtdImoveis === 1 ? '1 imóvel' : `${o.qtdImoveis} imóveis`;
        const activeClass = idx === state.activeIndex ? ' active' : '';
        return `
          <div class="combobox-item${activeClass}" data-id="${o.id}">
            <div class="combobox-item-main">
              <span class="combobox-item-name">${escapeHtml(o.nome)}</span>
              <span class="combobox-item-doc">${escapeHtml(o.cpfCnpj || 'Sem CPF/CNPJ')} • Cód. ${o.id}</span>
            </div>
            <span class="combobox-badge">${badgeText}</span>
          </div>
        `;
      })
      .join('');

    el.ownerDropdown.hidden = false;
  }

  function selectOwner(owner) {
    state.selectedOwner = owner;
    el.ownerSearch.value = owner ? `${owner.nome}${owner.cpfCnpj ? ' (' + owner.cpfCnpj + ')' : ''}` : '';
    el.btnClearOwner.hidden = !owner;
    el.btnGerar.disabled = !owner;
    el.ownerDropdown.hidden = true;
    state.activeIndex = -1;
    if (owner) {
      generateReport();
    }
  }

  function buildQueryString() {
    const params = new URLSearchParams({
      dataInicio: el.dataInicio.value || '2026-01-01',
      dataFim: el.dataFim.value || '2026-12-31',
      regime: el.regime.value,
      somentePagos: el.regime.value === 'caixa' ? 'true' : String(el.somentePagos.checked),
      incluirCaucao: String(el.incluirCaucao.checked),
      somenteComMovimento: String(el.somenteComMovimento.checked),
    });
    return params.toString();
  }

  async function generateReport() {
    if (!state.selectedOwner) return;
    state.mode = 'single';
    showError(null);
    el.emptyState.hidden = true;
    el.summarySection.hidden = true;
    el.reportsContainer.hidden = true;
    el.loadingState.hidden = false;
    el.btnExcel.disabled = true;
    el.btnPdf.disabled = true;
    el.btnPrint.disabled = true;

    try {
      const qs = buildQueryString();
      const res = await fetch(`/api/report/${state.selectedOwner.id}?${qs}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao gerar relatório');

      state.currentReport = data;
      renderReport(data);
    } catch (err) {
      showError(`Erro ao gerar relatório: ${err.message}`);
    } finally {
      el.loadingState.hidden = true;
    }
  }

  async function generateAllReports() {
    state.mode = 'all';
    state.selectedOwner = null;
    el.ownerSearch.value = '';
    el.btnClearOwner.hidden = true;
    el.btnGerar.disabled = true;
    el.ownerDropdown.hidden = true;

    showError(null);
    el.emptyState.hidden = true;
    el.summarySection.hidden = true;
    el.reportsContainer.hidden = true;
    el.loadingState.hidden = false;
    el.btnExcel.disabled = true;
    el.btnPdf.disabled = true;
    el.btnPrint.disabled = true;

    try {
      const qs = buildQueryString();
      const res = await fetch(`/api/report-all?${qs}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao gerar relatório geral');

      state.currentReport = data;
      renderReport(data);
    } catch (err) {
      showError(`Erro ao gerar todos os imóveis: ${err.message}`);
    } finally {
      el.loadingState.hidden = true;
    }
  }

  function renderReport(report) {
    const isAll = report.mode === 'all';
    el.summaryOwnerName.textContent = isAll
      ? `TODOS OS IMÓVEIS — ${report.totaisGerais.qtdProprietarios} proprietários (ordenado por proprietário)`
      : `${report.owner.nome} (${report.owner.cpfCnpj || 'CPF/CNPJ não informado'})`;

    el.kpiImoveis.textContent = isAll
      ? `${report.totaisGerais.qtdImoveis} (${report.totaisGerais.qtdProprietarios} donos)`
      : String(report.totaisGerais.qtdImoveis);
    el.kpiBruto.textContent = formatBRL(report.totaisGerais.rendBruto);
    el.kpiComissao.textContent = formatBRL(report.totaisGerais.valorComissao);
    el.kpiDespesas.textContent = formatBRL(report.totaisGerais.despesas);
    el.kpiSaldo.textContent = formatBRL(report.totaisGerais.saldo);

    // Quick jump pills only for single owner with 2+ properties
    if (!isAll && report.imoveis.length > 1) {
      el.propertyNavPills.innerHTML = report.imoveis
        .map(
          (im, idx) =>
            `<a class="nav-pill" href="#imovel-${im.ownerId}-${im.id}">${idx + 1}. ${escapeHtml(
              im.descricao.length > 28 ? im.descricao.slice(0, 28) + '…' : im.descricao
            )}</a>`
        )
        .join('');
    } else {
      el.propertyNavPills.innerHTML = '';
    }

    el.summarySection.hidden = false;

    // Count properties per owner for visual group divider in "all" mode
    const ownerPropCount = new Map();
    if (isAll) {
      report.imoveis.forEach((im) => {
        ownerPropCount.set(im.ownerId, (ownerPropCount.get(im.ownerId) || 0) + 1);
      });
    }

    let lastOwnerId = null;

    // Render one faithful report sheet per property
    el.reportsContainer.innerHTML = report.imoveis
      .map((im, propIdx) => {
        const ownerNome = im.ownerNome || report.owner?.nome || '';
        const ownerCpf = im.ownerCpfCnpj || report.owner?.cpfCnpj || '';

        let dividerHtml = '';
        if (isAll && im.ownerId !== lastOwnerId) {
          lastOwnerId = im.ownerId;
          const cnt = ownerPropCount.get(im.ownerId) || 1;
          dividerHtml = `
            <div class="owner-group-divider no-print">
              <span>${escapeHtml(ownerNome)}${ownerCpf ? ` — ${escapeHtml(ownerCpf)}` : ''}</span>
              <span>${cnt === 1 ? '1 imóvel' : `${cnt} imóveis`}</span>
            </div>
          `;
        }

        const partBadge = im.temCopropriedade
          ? `<span class="part-badge">Participação: ${escapeHtml(im.percentualLabel)}</span>`
          : '';

        let coOwnerHtml = '';
        if (im.temCopropriedade) {
          const othersList = (im.coproprietarios || [])
            .map(
              (c) =>
                `${escapeHtml(c.nome)}${c.cpfCnpj ? ` (${escapeHtml(c.cpfCnpj)})` : ''} — <strong>${escapeHtml(
                  c.percentualLabel
                )}</strong>`
            )
            .join(' &nbsp;•&nbsp; ');
          coOwnerHtml = `
            <div class="coowner-block">
              <div class="coowner-label">Copropriedade / Percentual de Participação no Imóvel</div>
              <div class="coowner-box">
                <span>Participação deste locador: <strong>${escapeHtml(im.percentualLabel)}</strong></span>
                ${othersList ? `<span>| &nbsp;Demais proprietários: ${othersList}</span>` : ''}
              </div>
            </div>
          `;
        }

        const bodyHtml =
          im.linhas.length === 0
            ? `<tr><td colspan="7" class="empty-table-msg">Nenhum rendimento ou despesa registrado neste período.</td></tr>`
            : im.linhas
                .map((linha, rowIdx) => {
                  const despesasCell =
                    linha.despesas > 0 && linha.despesasDetalhes?.length
                      ? `<button type="button" class="expense-btn" data-prop-idx="${propIdx}" data-row-idx="${rowIdx}" title="Clique para ver o detalhamento das despesas">${formatBRL(
                          linha.despesas
                        )}</button>`
                      : formatBRL(linha.despesas);

                  return `
                    <tr>
                      <td class="col-mes">${escapeHtml(linha.mesLabel)}</td>
                      <td class="col-locatario">${escapeHtml(linha.locatario)}</td>
                      <td class="col-cpf">${escapeHtml(linha.cpf)}</td>
                      <td class="col-money">${formatBRL(linha.rendBruto)}</td>
                      <td class="col-money">${formatBRL(linha.valorComissao)}</td>
                      <td class="col-money">${despesasCell}</td>
                      <td class="col-money">${formatBRL(linha.saldo)}</td>
                    </tr>
                  `;
                })
                .join('');

        return `
          ${dividerHtml}
          <article class="report-sheet" id="imovel-${im.ownerId}-${im.id}">
            <div class="report-title-bar">RELATÓRIO RENDIMENTOS POR IMÓVEL</div>

            <div class="report-meta-row1">
              <div class="meta-block">
                <div class="meta-label">
                  <span>CPF/CNPJ do Locador</span>
                  <span>(Beneficiário Rendimento)</span>
                </div>
                <div class="meta-box">${escapeHtml(ownerCpf)}</div>
              </div>

              <div class="meta-block">
                <div class="meta-label">
                  <span>Nome do Locador</span>
                  <span>Nome Empresarial do Locador</span>
                </div>
                <div class="meta-box">${escapeHtml(ownerNome)}</div>
              </div>

              <div class="meta-block">
                <div class="meta-label">
                  <span>${im.temCopropriedade ? 'Tipo do Imóvel / Participação' : 'Tipo do Imóvel'}</span>
                </div>
                <div class="meta-box">
                  <span>${escapeHtml(im.tipoImovel)}</span>
                  ${partBadge}
                </div>
              </div>

              <div class="meta-block">
                <div class="meta-label">
                  <span>Período</span>
                </div>
                <div class="meta-box">${escapeHtml(report.periodo.dataInicioBR)}</div>
                <div class="meta-box meta-box-stacked">${escapeHtml(report.periodo.dataFimBR)}</div>
              </div>
            </div>

            <div class="report-meta-row2">
              <div class="meta-block">
                <div class="meta-label">Endereço do Imóvel</div>
                <div class="meta-box">${escapeHtml(im.endereco)}</div>
              </div>
              <div class="meta-block">
                <div class="meta-label">UF</div>
                <div class="meta-box">${escapeHtml(im.uf)}</div>
              </div>
              <div class="meta-block">
                <div class="meta-label">Município</div>
                <div class="meta-box">${escapeHtml(im.municipio)}</div>
              </div>
              <div class="meta-block">
                <div class="meta-label">CEP</div>
                <div class="meta-box">${escapeHtml(im.cep)}</div>
              </div>
            </div>

            ${coOwnerHtml}

            <div class="report-table-wrap">
              <table class="report-table">
                <thead>
                  <tr>
                    <th style="width: 8%">Mês</th>
                    <th style="width: 30%">Locatário</th>
                    <th style="width: 16%">CPF</th>
                    <th style="width: 11.5%">Rend. Bruto</th>
                    <th style="width: 11.5%">Valor Comissão</th>
                    <th style="width: 11.5%">Despesas</th>
                    <th style="width: 11.5%">Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  ${bodyHtml}
                </tbody>
                <tfoot>
                  <tr>
                    <td colspan="3" class="total-label">TOTAL DO IMÓVEL</td>
                    <td class="col-money">${formatBRL(im.totais.rendBruto)}</td>
                    <td class="col-money">${formatBRL(im.totais.valorComissao)}</td>
                    <td class="col-money">${formatBRL(im.totais.despesas)}</td>
                    <td class="col-money">${formatBRL(im.totais.saldo)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </article>
        `;
      })
      .join('');

    el.reportsContainer.hidden = false;
    el.btnExcel.disabled = false;
    el.btnPdf.disabled = false;
    el.btnPrint.disabled = false;
  }

  function openExpenseModal(propIdx, rowIdx) {
    const im = state.currentReport?.imoveis?.[propIdx];
    const linha = im?.linhas?.[rowIdx];
    if (!linha) return;

    el.expenseModalTitle.textContent = `Despesas — ${linha.mesLabel} (${im.descricao})`;
    const rows = (linha.despesasDetalhes || [])
      .map(
        (d) => `
        <tr>
          <td>${escapeHtml(d.data)}</td>
          <td>${escapeHtml(d.documento)}</td>
          <td>${escapeHtml(d.historico)}</td>
          <td>${formatBRL(d.valor)}</td>
        </tr>
      `
      )
      .join('');

    el.expenseModalBody.innerHTML = `
      <table class="expense-list">
        <thead>
          <tr>
            <th>Data</th>
            <th>Doc.</th>
            <th>Descrição</th>
            <th>Valor</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
        <tfoot>
          <tr>
            <th colspan="3">Total de Despesas no Mês</th>
            <th>${formatBRL(linha.despesas)}</th>
          </tr>
        </tfoot>
      </table>
    `;
    el.expenseModal.hidden = false;
  }

  function syncRegimeUI() {
    const isCaixa = el.regime.value === 'caixa';
    el.somentePagos.disabled = isCaixa;
    if (isCaixa) el.somentePagos.checked = true;
    el.wrapSomentePagos.classList.toggle('disabled', isCaixa);
  }

  // Event Listeners
  el.ownerSearch.addEventListener('focus', () => {
    const q = normalizeText(el.ownerSearch.value);
    state.filteredOwners = q
      ? state.owners.filter(
          (o) => normalizeText(o.nome).includes(q) || normalizeText(o.cpfCnpj).includes(q)
        )
      : state.owners;
    renderDropdown();
  });

  el.ownerSearch.addEventListener('input', () => {
    const q = normalizeText(el.ownerSearch.value);
    state.selectedOwner = null;
    el.btnGerar.disabled = true;
    el.btnClearOwner.hidden = !el.ownerSearch.value;
    state.activeIndex = 0;
    state.filteredOwners = q
      ? state.owners.filter(
          (o) => normalizeText(o.nome).includes(q) || normalizeText(o.cpfCnpj).includes(q)
        )
      : state.owners;
    renderDropdown();
  });

  el.ownerSearch.addEventListener('keydown', (e) => {
    if (el.ownerDropdown.hidden) return;
    const max = Math.min(state.filteredOwners.length, 60) - 1;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      state.activeIndex = Math.min(max, state.activeIndex + 1);
      renderDropdown();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      state.activeIndex = Math.max(0, state.activeIndex - 1);
      renderDropdown();
    } else if (e.key === 'Enter' && state.activeIndex >= 0 && state.filteredOwners[state.activeIndex]) {
      e.preventDefault();
      selectOwner(state.filteredOwners[state.activeIndex]);
    } else if (e.key === 'Escape') {
      el.ownerDropdown.hidden = true;
    }
  });

  el.ownerDropdown.addEventListener('mousedown', (e) => {
    const item = e.target.closest('.combobox-item');
    if (!item) return;
    const id = Number(item.dataset.id);
    const owner = state.owners.find((o) => o.id === id);
    if (owner) selectOwner(owner);
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#ownerCombobox')) {
      el.ownerDropdown.hidden = true;
    }
  });

  el.btnClearOwner.addEventListener('click', () => {
    selectOwner(null);
    el.summarySection.hidden = true;
    el.reportsContainer.hidden = true;
    el.emptyState.hidden = false;
    el.btnExcel.disabled = true;
    el.btnPdf.disabled = true;
    el.btnPrint.disabled = true;
    el.ownerSearch.focus();
  });

  el.btnGerar.addEventListener('click', generateReport);
  el.btnGerarTodos.addEventListener('click', generateAllReports);

  [el.dataInicio, el.dataFim, el.regime, el.somentePagos, el.incluirCaucao, el.somenteComMovimento].forEach((input) => {
    input.addEventListener('change', () => {
      syncRegimeUI();
      if (state.mode === 'all' && state.currentReport) generateAllReports();
      else if (state.selectedOwner) generateReport();
    });
  });

  document.querySelectorAll('.quick-years .chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const year = btn.dataset.year;
      document.querySelectorAll('.quick-years .chip').forEach((c) => c.classList.remove('active'));
      btn.classList.add('active');
      el.dataInicio.value = `${year}-01-01`;
      el.dataFim.value = `${year}-12-31`;
      if (state.mode === 'all' && state.currentReport) generateAllReports();
      else if (state.selectedOwner) generateReport();
    });
  });

  el.btnExcel.addEventListener('click', () => {
    const qs = buildQueryString();
    if (state.mode === 'all' && state.currentReport) {
      window.location.href = `/api/report-all/excel?${qs}`;
      return;
    }
    if (!state.selectedOwner) return;
    window.location.href = `/api/report/${state.selectedOwner.id}/excel?${qs}`;
  });

  el.btnPrint.addEventListener('click', async () => {
    if (electronAPI?.printReport) {
      const res = await electronAPI.printReport();
      if (res && !res.ok && res.error) {
        showError(`Erro ao imprimir: ${res.error}`);
      }
    } else {
      window.print();
    }
  });

  el.btnPdf.addEventListener('click', async () => {
    if (!electronAPI?.savePdf || !state.currentReport) return;
    const yearTag = (el.dataInicio.value || '2026').slice(0, 4);
    let filename;
    if (state.mode === 'all') {
      filename = `Relatorio_Rendimentos_TODOS_IMOVEIS_${yearTag}.pdf`;
    } else {
      const safeOwner = state.currentReport.owner.nome
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      filename = `Relatorio_Rendimentos_${safeOwner}_${yearTag}.pdf`;
    }
    el.btnPdf.disabled = true;
    try {
      await electronAPI.savePdf(filename);
    } catch (err) {
      showError(`Erro ao salvar PDF: ${err.message}`);
    } finally {
      el.btnPdf.disabled = false;
    }
  });

  // Update Modal Logic
  let pendingUpdate = null;

  const closeUpdateModal = () => {
    el.updateModal.hidden = true;
  };
  el.btnCloseUpdateModal.addEventListener('click', closeUpdateModal);
  el.btnCloseUpdateFooter.addEventListener('click', closeUpdateModal);
  el.updateModal.addEventListener('click', (e) => {
    if (e.target === el.updateModal) closeUpdateModal();
  });

  el.btnUpdate.addEventListener('click', async () => {
    pendingUpdate = null;
    el.updateModal.hidden = false;
    el.updateProgressWrap.hidden = true;
    el.updateNotes.hidden = true;
    el.btnInstallUpdate.hidden = true;
    el.btnInstallUpdate.disabled = false;
    el.updateStatusText.textContent = 'Verificando atualizações em github.com/junin1737/geradorrel...';

    if (!electronAPI?.checkForUpdates) {
      el.updateStatusText.textContent =
        'A verificação automática está disponível no aplicativo instalado (Windows). Repositório: github.com/junin1737/geradorrel';
      return;
    }

    const res = await electronAPI.checkForUpdates();
    if (res.status === 'error') {
      el.updateStatusText.textContent = `Não foi possível verificar atualizações: ${res.error}`;
      return;
    }

    if (res.status === 'up-to-date') {
      el.updateStatusText.textContent = `Você já está na versão mais recente (v${res.currentVersion}).`;
      return;
    }

    if (res.status === 'available') {
      pendingUpdate = res;
      el.updateStatusText.textContent = `Nova versão disponível: v${res.latestVersion} (atual: v${res.currentVersion}).`;
      if (res.notes) {
        el.updateNotes.textContent = res.notes;
        el.updateNotes.hidden = false;
      }
      el.btnInstallUpdate.textContent = res.assetUrl ? 'Baixar e Instalar' : 'Abrir página da versão';
      el.btnInstallUpdate.hidden = false;
    }
  });

  el.btnInstallUpdate.addEventListener('click', async () => {
    if (!pendingUpdate || !electronAPI) return;
    if (!pendingUpdate.assetUrl) {
      await electronAPI.openExternal(pendingUpdate.releaseUrl);
      return;
    }

    el.btnInstallUpdate.disabled = true;
    el.updateProgressWrap.hidden = false;
    el.updateProgressFill.style.width = '0%';
    el.updateProgressLabel.textContent = 'Iniciando download...';

    electronAPI.onUpdateProgress((p) => {
      const pct = p.percent || 0;
      el.updateProgressFill.style.width = `${pct}%`;
      el.updateProgressLabel.textContent = `Baixando atualização... ${pct}%`;
    });

    const res = await electronAPI.downloadAndInstallUpdate(
      pendingUpdate.assetUrl,
      pendingUpdate.assetName
    );
    if (!res.ok) {
      el.updateStatusText.textContent = `Erro ao baixar atualização: ${res.error}`;
      el.btnInstallUpdate.disabled = false;
    } else {
      el.updateProgressFill.style.width = '100%';
      el.updateProgressLabel.textContent = 'Abrindo instalador...';
    }
  });

  el.reportsContainer.addEventListener('click', (e) => {
    const btn = e.target.closest('.expense-btn');
    if (!btn) return;
    openExpenseModal(Number(btn.dataset.propIdx), Number(btn.dataset.rowIdx));
  });

  el.btnCloseExpenseModal.addEventListener('click', () => {
    el.expenseModal.hidden = true;
  });
  el.expenseModal.addEventListener('click', (e) => {
    if (e.target === el.expenseModal) el.expenseModal.hidden = true;
  });

  // Config Modal
  el.btnDbConfig.addEventListener('click', async () => {
    el.configMsg.hidden = true;
    try {
      const res = await fetch('/api/config');
      const cfg = await res.json();
      el.cfgDatabase.value = cfg.database || '';
      el.cfgHost.value = cfg.host || '127.0.0.1';
      el.cfgPort.value = cfg.port || 3050;
      el.cfgUser.value = cfg.user || 'SYSDBA';
      el.cfgPassword.value = '';
    } catch (_) {}
    el.configModal.hidden = false;
  });

  const closeConfig = () => {
    el.configModal.hidden = true;
  };
  el.btnCloseConfigModal.addEventListener('click', closeConfig);
  el.btnCancelConfig.addEventListener('click', closeConfig);
  el.configModal.addEventListener('click', (e) => {
    if (e.target === el.configModal) closeConfig();
  });

  el.configForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    el.btnSaveConfig.disabled = true;
    el.configMsg.hidden = true;
    try {
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          database: el.cfgDatabase.value.trim(),
          host: el.cfgHost.value.trim(),
          port: Number(el.cfgPort.value) || 3050,
          user: el.cfgUser.value.trim(),
          password: el.cfgPassword.value,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao testar conexão');
      el.configMsg.className = 'config-msg ok';
      el.configMsg.textContent = 'Conexão testada e salva com sucesso!';
      el.configMsg.hidden = false;
      await checkHealth();
      await loadOwners();
      setTimeout(closeConfig, 900);
    } catch (err) {
      el.configMsg.className = 'config-msg err';
      el.configMsg.textContent = `Falha: ${err.message}`;
      el.configMsg.hidden = false;
    } finally {
      el.btnSaveConfig.disabled = false;
    }
  });

  // Boot
  syncRegimeUI();
  checkHealth().then((ok) => {
    if (ok) loadOwners();
  });
})();
