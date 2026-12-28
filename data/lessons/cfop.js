(() => {
  'use strict';
  const {stages, intro}=window.TwistForgeCFOP;
  const ids=['MAIN3X3-0','FIRST3-menu','MAIN3X3-3','MAIN3X3-4','MAIN3X3-5'];
  const name='КФОП (CFOP)';
  const destinations=['CROSS','F2L_CASES','OLL','PLL','COLL_CASES','ROUX'];
  const practice=['Cross · Уроки креста','41 случай F2L','57 случаев OLL','21 случай PLL','40 случаев COLL','Уроки Roux'];
  const captions=['Вид снизу','Два слоя','Верхняя грань','Готовый куб','Углы на месте','Два блока'];
  const pace = {
    Cross: 'До первого хода проследите путь двух рёбер. Если они уже стоят в правильном порядке друг относительно друга, совместите их с центрами одним доворотом D, D′ или D2. Во время последнего хода найдите угол первой пары.',
    F2L: 'Соберите одну пару медленно. Как только понятна вставка, переведите взгляд на другой угол с белой наклейкой. Завершите вставку, не останавливаясь для повторной проверки пары.',
    OLL: 'Пока ставите четвёртую пару, следите, какие верхние рёбра она оставит жёлтым вверх. После вставки проверьте рисунок и выберите хват по углам. Отработайте переход от последнего хода F2L сразу к первому ходу OLL.',
    PLL: 'Найдите на двух соседних сторонах совпадающую пару углов или одноцветный блок. Если этого мало, посмотрите третью сторону. Перед стартом отметьте цвет блока и проследите, где он окажется, чтобы сразу довернуть верх.',
    COLL: 'Сначала по жёлтым наклейкам выберите семейство, затем сравните одну пару боковых наклеек углов. Отработайте подряд две похожие схемы, пока не сможете назвать различие до первого хода.',
    Roux: 'Найдите короткую пару для первого блока и до начала вставки выберите ребро для его второй половины. Во втором блоке пользуйтесь свободным средним слоем, пока левая сторона остаётся собранной.'
  };
  const sections=[...stages,{
    id:'G2F-6',code:'COLL',title:'Углы последнего слоя',
    goal:'После F2L проверьте верхнюю грань. Если уже виден жёлтый крест, можно за один алгоритм развернуть и расставить все четыре угла.',
    steps:['Найдите жёлтые наклейки углов. По их положению выберите группу схем.',
      'Сравните цвета углов на боковых гранях со схемой. Боковые цвета рёбер при выборе алгоритма не учитываются.',
      'Выполните формулу. При необходимости поверните верхний слой, чтобы углы совпали с боковыми центрами.'],
    check:'Верхняя грань жёлтая, все углы на своих местах, первые два слоя сохранены. Если остались несобранные рёбра, выберите перестановку Ua, Ub, H или Z в PLL.',
    tip:'Если жёлтый крест ещё не собран, используйте обычный этап OLL.'
  },{
    id:'G2F-7',code:'Roux',title:'Сборка блоками',
    goal:'В методе Жиля Ру сборку начинают с двух блоков 1×2×3. Средний вертикальный слой между ними остаётся свободным для работы с рёбрами.',
    steps:['Соберите блок в двух нижних рядах левой грани. Постройте такой же блок справа, сохранив левый.',
      'На этапе CMLL разверните и расставьте четыре верхних угла. Положение оставшихся рёбер пока не важно.',
      'На этапе LSE ориентируйте шесть рёбер, установите верхнее левое и верхнее правое, затем расставьте последние четыре ребра.'],
    check:'Оба блока и углы сохранены. Цвета всех рёбер и центров совпадают с цветами своих граней.',
    tip:'Roux можно изучать с первого блока. Предварительно собирать крест CFOP не требуется.'
  }];
  const byId=(phase,id)=>{
    const item=phase.items.find(item=>item.id===id);
    if(!item)throw Error('Не найден урок '+id);
    return item;
  };

  // Keep the original article IDs and indices for bookmarks, review notes and rg2://pager.
  // Only reachable items belong in the 3×3 course and its search results.
  function prepare(catalog){
    const phases=new Map(catalog.phases.map(p=>[p.id,p]));
    const main=phases.get('MAIN3X3'), guide=phases.get('G2F');
    const archived=new Map(), hidden=new Set();
    function reachable(root){
      const seen=new Set(),pending=[root];
      while(pending.length){
        const id=pending.pop();
        if(seen.has(id))continue;
        seen.add(id);
        for(const child of phases.get(id)?.items||[])if(child.target_phase)pending.push(child.target_phase);
      }
      return seen;
    }
    const before=reachable(main.id);
    // Keep old item IDs addressable while grouping both paths under one card.
    const first={id:'FIRST3',title:'Для начинающих',first:true,items:[
      byId(main,'MAIN3X3-2'),byId(main,'MAIN3X3-1'),
      {id:'FIRST3-speed',title:'Ускорения',target_phase:'ACCEL',kind:'submenu',module:'TwistForge',first:true}
    ]};
    main.items=main.items.filter(i=>!first.items.includes(i));
    main.items.push({id:'FIRST3-menu',index:6,title:first.title,target_phase:first.id,kind:'submenu',module:'TwistForge',
      summary:'Через ромашку · Послойная сборка · Ускорения'});
    catalog.phases.push(first);phases.set(first.id,first);
    function select(phase,visible){
      const removed=phase.items.filter(item=>!visible.includes(item.id));
      for(const item of removed)hidden.add(item.id);
      archived.set(phase.id,removed);
      phase.items=visible.map(id=>byId(phase,id));
    }
    const overview=byId(guide,'G2F-0');
    Object.assign(overview,{title:name,html:intro,kind:'submenu',target_phase:'G2F'});
    select(main,ids);
    Object.assign(byId(main,'MAIN3X3-3'),{title:name,html:intro,kind:'submenu'});
    select(guide,sections.map(stage=>stage.id));
    guide.title=name;
    sections.forEach(({code,title,goal,steps,check},i)=>{
      const target=phases.get(destinations[i]);
      const label=code+' · '+title;
      target.title=label;
      Object.assign(guide.items[i],{title:label,target_phase:target.id,html:[goal,...steps,check].join(' '),kind:'submenu'});
    });
    for(const category of catalog.categories)for(const id of reachable(category.target_phase))before.delete(id);
    for(const id of before)for(const item of phases.get(id)?.items||[])hidden.add(item.id);
    return {archived,hidden};
  }

  function render({esc,icon,favorites}){
    const cards=sections.map(({id,code,title,goal,steps,check,tip},i)=>{
      const saved=favorites.has(id);
      return `<section class="cfop-stage" aria-labelledby="cfop-${code}">
        <header><span class="cfop-number">${i<4?'0'+(i+1):icon('cube')}</span><h2 id="cfop-${code}">${code} <span>${esc(title)}</span></h2>
          <button type="button" class="icon-button" data-favorite="${id}" aria-label="${saved?'Убрать из избранного':'В избранное'} · ${code}" aria-pressed="${saved}">${icon(saved?'check':'star')}</button></header>
        <div class="tf-objective"><figure><img alt="${esc(title)}" width="92" height="92" src="${window.TwistForgeArt.target(code)}">
          <figcaption>${captions[i]}</figcaption></figure>
          <p><strong>Цель.</strong> ${esc(goal)}</p></div>
        <details class="tf-speed"><summary>Разбор и ускорение</summary>
          <dl><div><dt>Как выполнить ${code}</dt><dd><ol>${steps.map(step=>`<li>${esc(step)}</li>`).join('')}</ol>
          <p>${esc(tip)}</p></dd></div><div><dt>Как ускорить</dt><dd>${esc(pace[code])}</dd></div></dl>
        </details>
        <p class="cfop-check"><strong>Проверка</strong>${esc(check)}</p>
        <button type="button" class="action-button" data-open-item="${id}">${practice[i]} ${icon('arrow')}</button>
      </section>`;
    });
    return `<div class="cfop-course"><header><div class="eyebrow">Кубик 3×3 · 4 этапа</div><h1 class="page-title">${name}</h1>
      <p>${esc(intro)}</p><span class="cfop-author">Автор гайда · Павел</span></header><div class="cfop-steps">${cards.slice(0,4).join('')}</div>
      <h2>Дополнительно</h2><div class="cfop-steps">${cards.slice(4).join('')}</div>
      </div>`;
  }
  function navigation(id,esc,icon){
    const i=destinations.indexOf(id);
    if(i===-1)return '';
    const button=(to,text,arrow)=>`<button class="action-button" type="button" data-route="${esc(JSON.stringify({type:'phase',id:to}))}">${arrow==='back'?icon('back'):''}${esc(text)}${arrow==='next'?icon('arrow'):''}</button>`;
    const next=i<3?button(destinations[i+1],'Далее · '+stages[i+1].code,'next'):'';
    return `<nav class="cfop-navigation" aria-label="Этапы сборки">${button('G2F','К гайду CFOP','back')}${next}</nav>`;
  }
  window.TwistForgeCourse={prepare,render,navigation};
})();
