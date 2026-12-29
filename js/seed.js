/* Демонстраційні дані: проєкт, люди й дати вигадані. */
window.SEED = {
  version: 1,
  project: { name: 'Демо: будівництво сонячної станції', start: '2027-01', end: '2027-12' },
  people: [
    { id: 'p-olena', name: 'Олена', initials: 'ОЛ', role: 'Керівниця проєкту', type: 'staff', color: 0 },
    { id: 'p-andrii', name: 'Андрій', initials: 'АН', role: 'Головний інженер', type: 'staff', color: 2 },
    { id: 'p-mariia', name: 'Марія', initials: 'МА', role: 'Юристка', type: 'staff', color: 3 },
    { id: 'p-taras', name: 'Тарас', initials: 'ТА', role: 'Закупівлі', type: 'staff', color: 1 },
    { id: 'g-brigade', name: 'Монтажна бригада', initials: 'МБ', role: 'Роботи на майданчику', type: 'group', color: 9 }
  ],
  milestones: [
    { id: 'm-permit', title: 'Дозвіл отримано', date: '2027-04-15', taskId: null },
    { id: 'm-start', title: 'Пуск станції', date: '2027-11-15', taskId: null }
  ],
  tasks: [
    { id: 't-docs', title: 'Документи', kind: 'group', status: 'progress', progress: 0, start: '2027-01-11', end: '2027-04-15', people: ['p-mariia'], children: [
      { id: 't-docs-land', title: 'Договір оренди землі', kind: 'prio', status: 'progress', progress: 40, start: '2027-01-11', end: '2027-02-12', people: ['p-mariia'], children: [] },
      { id: 't-docs-grid', title: 'Технічні умови на приєднання', kind: 'dev', status: 'todo', progress: 0, start: '2027-02-01', end: '2027-03-19', people: ['p-andrii', 'p-mariia'], children: [] },
      { id: 't-docs-permit', title: 'Дозвіл на будівництво', kind: 'dev', status: 'todo', progress: 0, start: '2027-03-01', end: '2027-04-15', people: ['p-mariia'], children: [] } ] },
    { id: 't-design', title: 'Проєктування', kind: 'dev', status: 'todo', progress: 0, start: '2027-02-01', end: '2027-04-30', people: ['p-andrii'], children: [
      { id: 't-design-geo', title: 'Геодезія та ґрунти', kind: 'build', status: 'todo', progress: 0, start: '2027-02-01', end: '2027-02-26', people: ['p-andrii'], children: [] },
      { id: 't-design-plan', title: 'Робочі креслення', kind: 'build', status: 'todo', progress: 0, start: '2027-03-01', end: '2027-04-30', people: ['p-andrii'], children: [] } ] },
    { id: 't-buy', title: 'Закупівля обладнання', kind: 'build', status: 'todo', progress: 0, start: '2027-03-15', end: '2027-07-30', people: ['p-taras'], children: [
      { id: 't-buy-panels', title: 'Сонячні панелі', kind: 'build', status: 'todo', progress: 0, start: '2027-03-15', end: '2027-06-30', people: ['p-taras'], children: [] },
      { id: 't-buy-inv', title: 'Інвертори', kind: 'build', status: 'todo', progress: 0, start: '2027-04-01', end: '2027-07-16', people: ['p-taras'], children: [] },
      { id: 't-buy-tr', title: 'Трансформатор', kind: 'prio', status: 'risk', progress: 0, start: '2027-03-15', end: '2027-07-30', people: ['p-taras', 'p-andrii'], children: [] } ] },
    { id: 't-build', title: 'Будівництво', kind: 'build', status: 'todo', progress: 0, start: '2027-05-03', end: '2027-10-15', people: ['g-brigade'], children: [
      { id: 't-build-site', title: 'Підготовка майданчика', kind: 'build', status: 'todo', progress: 0, start: '2027-05-03', end: '2027-05-28', people: ['g-brigade'], children: [] },
      { id: 't-build-mount', title: 'Монтаж конструкцій', kind: 'build', status: 'todo', progress: 0, start: '2027-06-01', end: '2027-08-13', people: ['g-brigade'], children: [] },
      { id: 't-build-el', title: 'Електромонтаж', kind: 'build', status: 'todo', progress: 0, start: '2027-08-02', end: '2027-10-15', people: ['g-brigade', 'p-andrii'], children: [] } ] },
    { id: 't-run', title: 'Випробування і пуск', kind: 'prio', status: 'todo', progress: 0, start: '2027-10-18', end: '2027-11-15', people: ['p-andrii', 'p-olena'], children: [] },
    { id: 't-team', title: 'Навчання персоналу', kind: 'build', status: 'todo', progress: 0, start: '2027-09-06', end: '2027-10-29', people: ['p-olena'], children: [] }
  ]
};
