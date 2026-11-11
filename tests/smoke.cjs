// Shakhayein interactive family tree regression suite
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { JSDOM, VirtualConsole } = require('jsdom');
const html = fs.readFileSync('ios/Shakhayein/Resources/index.html', 'utf8');
const embedded = html.match(/<script>([\s\S]*?)<\/script>/i);
assert(embedded,'Bundled family tree JavaScript is missing');
new vm.Script(embedded[1],{filename:'shakhayein-inline.js'});
const errors=[],alerts=[];
const makeWindow=(before)=>new JSDOM(html,{
 url:'https://shakhayein.test/',
 runScripts:'dangerously',pretendToBeVisual:true,
 virtualConsole:(()=>{const vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));return vc})(),
 beforeParse(win){win.scrollTo=()=>{};win.alert=x=>alerts.push(x);win.confirm=()=>true;if(before)before(win)}
});
const dom=makeWindow(), d=dom.window.document, Event=dom.window.Event;
const data=()=>JSON.parse(dom.window.localStorage.getItem('kinship-family-v1')||'[]');
const click=(selector,root=d)=>{const el=root.querySelector(selector);assert(el,'Missing: '+selector);el.click();return el};
const submit=(name,birth)=>{
 const form=clickless('#memberForm');
 form.querySelector('[name=name]').value=name;
 if(birth!=null)form.querySelector('[name=birth]').value=birth;
 form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
};
const clickless=s=>{const e=d.querySelector(s);assert(e,'Missing: '+s);return e};
const member=name=>{const p=data().find(p=>p.name===name);assert(p,'Member not found: '+name);return p};
const node=name=>{const p=member(name);return clickless('.treeNode[data-open="'+p.id+'"]')};
const positions=name=>{const n=node(name);return {x:parseFloat(n.style.left),y:parseFloat(n.style.top)}};
const openMember=name=>node(name).click();
assert(d.querySelector('#tree').classList.contains('active'),'App MUST open directly on the tree');
assert(d.querySelector('#tree').classList.contains('overview-mode'),'Family overview is default on first launch');
assert.equal(d.querySelector('#modeOverview').getAttribute('aria-pressed'),'true');
assert(d.querySelector('#overviewViewport .overviewEmpty'),'First launch welcomes the family without requiring chart zoom');
click('#modeChart');
assert(d.querySelector('#tree').classList.contains('chart-mode'),'Full chart view can be opened');
click('#modeOverview');
assert(d.querySelector('#tree').classList.contains('overview-mode'),'Family overview can be restored');
assert(!d.body.classList.contains('menu-open'),'Menu must initially be closed');
assert.equal(d.querySelectorAll('.treeNode').length,0,'Empty family shows start screen');
assert(d.querySelector('[data-start-tree]'),'Tree must offer a first-person action');
assert(d.querySelector('#zoomDownFloat')&&d.querySelector('#zoomUpFloat')&&d.querySelector('#zoomFitFloat'),'Persistent zoom controls required');
assert(d.querySelector('#treePan'),'Scaled scroll area exists');
assert(d.querySelector('#appChrome'),'The app should have a dedicated top toolbar');
assert(d.querySelector('#appChrome #menuToggle'),'Menu must sit inside top toolbar');
assert(html.includes('top:var(--chrome-height)'),'Tree viewport must reserve header space');
assert(d.querySelectorAll('.splashTree .splashRoot').length>=5,'Splash should have growing roots');
assert(d.querySelector('#appSplash')&&d.querySelector('#skipSplash'),'Splash should include Skip');
click('#skipSplash');
assert(d.querySelector('#appSplash').classList.contains('hidden'),'Skip hides splash');
click('#menuToggle');
const effects=d.querySelector('#visualEffects');
assert(effects,'Visual effects switch is present');
effects.checked=false;
effects.dispatchEvent(new Event('change',{bubbles:true}));
assert(d.body.classList.contains('no-effects'),'Effects switch disables effects');
assert.equal(dom.window.localStorage.getItem('shakhayein-visual-effects'),'off');
click('#replaySplash');
assert(d.querySelector('#appSplash').classList.contains('hidden'),'Splash skipped with effects disabled');
click('#menuToggle');
effects.checked=true;
effects.dispatchEvent(new Event('change',{bubbles:true}));
assert(d.body.classList.contains('visual-effects'),'Effects can be enabled again');
click('#replaySplash');
assert(!d.querySelector('#appSplash').classList.contains('hidden'),'Replay starts splash');
click('#skipSplash');
assert(d.querySelector('#appSplash').classList.contains('hidden'),'Replay can be skipped');
console.log('✓ Top header, growing roots splash, skip and effects opt-out');

click('#menuToggle');
assert(d.body.classList.contains('menu-open'),'Menu button opens all options');
const animate=d.querySelector('#menuAnimations');
assert(animate.checked,'Menu animation is enabled initially');
animate.checked=false;animate.dispatchEvent(new Event('change',{bubbles:true}));
assert(d.body.classList.contains('no-animations'),'Disable menu motion');
animate.checked=true;animate.dispatchEvent(new Event('change',{bubbles:true}));
assert(!d.body.classList.contains('no-animations'),'Re-enable menu motion');
assert.equal(d.querySelector('#menuToggle').getAttribute('aria-expanded'),'true');
click('#menuToggle');
assert(!d.body.classList.contains('menu-open'),'Second tap closes menu');
assert(d.querySelector('#tree').classList.contains('active'),'Closing menu shows tree');
click('#menuToggle');
click('#menuAdd');
assert(!d.body.classList.contains('menu-open'));
submit('Test Person');
assert.equal(data().length,1);
assert.equal(member('Test Person').birth,'','Unknown birth date must be allowed');
assert(d.querySelector('#overviewViewport .forestPerson'),'Person should appear on horizontal forest. JS errors: '+errors.join(' | ')+' | Family overview: '+d.querySelector('#overviewViewport').innerHTML.slice(0,450));
assert(d.querySelector('.forestPerson[data-open="'+member('Test Person').id+'"]'),'Forest cards link to the correct person');
click('[data-relative="father"]');
submit('Father Example','15021956');
assert.equal(member('Father Example').birth,'1956-02-15','Typed date normalized to ISO');
assert(member('Test Person').parents.includes(member('Father Example').id));
click('#closeModal');
openMember('Test Person');
click('[data-relative="mother"]');
submit('Mother Example','1958-03-21');
assert.equal(member('Mother Example').birth,'1958-03-21');
assert.equal(member('Test Person').parents.length,2);
click('#closeModal');
openMember('Test Person');
click('[data-relative="brother"]');
submit('Brother Example');
assert.equal(member('Brother Example').parents.length,2,'Brother shares two parents');
click('#closeModal');
const father=positions('Father Example'),mother=positions('Mother Example'),me=positions('Test Person'),brother=positions('Brother Example');
assert.equal(father.y,mother.y,'Parents share a generation');
assert(father.y<me.y,'Parents are above child');
assert.equal(me.y,brother.y,'Siblings share a generation');
assert(d.querySelector('#overviewViewport .forestGeneration')&&d.querySelector('#overviewViewport .forestHouseGen'),'Ancestor and household generations must be labeled');
assert(d.querySelector('#overviewViewport .forestTreeTop'),'Separate ancestral trees must have names');
assert(d.querySelector('#overviewViewport .forestDescendant'),'Ancestry links to the shared household without crossing the other family tree');
assert(d.querySelector('#treeWorld svg path'),'Tree has visible connecting branches');
const zoomBefore=parseInt(d.querySelector('#zoomLevel').textContent,10);
click('#zoomUpFloat');
assert(parseInt(d.querySelector('#zoomLevel').textContent,10)>zoomBefore,'Zoom in should increase scale');
click('#zoomDownFloat');click('#zoomFitFloat');
assert(d.querySelector('#treePan').style.width.includes('px'),'Scroll area width changes with scale');
openMember('Father Example');
assert(node('Father Example').classList.contains('selected'),'Selected member highlight visible');
click('#closeModal');
const generation=d.querySelector('.chartGenerationLabel');
assert(generation,'Generation label is rendered and clickable');
generation.click();
assert(d.querySelector('#generationForm'),'Generation title editor should open');
d.querySelector('#generationForm input[name=name]').value='Founding Generation';
d.querySelector('#generationForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
assert(d.querySelector('.chartGenerationLabel').textContent.includes('Founding Generation'),'Custom generation label displayed');
click('#menuToggle');
d.querySelector('#menuSearch').value='Founding Generation';
d.querySelector('#menuSearch').dispatchEvent(new Event('input',{bubbles:true}));
assert(d.querySelectorAll('#menuResults [data-jump]').length>=2,'Generation label must find members');
click('#menuToggle');
console.log('✓ Zoom/fit, selected highlight, generation editing and text search');
console.log('✓ Default full-screen tree, tappable menu, parent/sibling links, unknown DOB, typed dates');

openMember('Father Example');
click('[data-relative="spouse"]');
submit('New Partner');
click('#closeModal');
const partner=positions('New Partner');
assert.equal(partner.y,positions('Father Example').y,'Spouse must share generation');
assert.equal(Math.abs(partner.x-positions('Father Example').x),208,'Spouses must occupy adjacent cards in the same generation');

openMember('Father Example');
click('[data-children]');
const form=clickless('#childrenForm');
form.querySelector('[name=total]').value='6';
form.querySelector('[name=other]').value=member('New Partner').id;
form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
let children=data().filter(p=>p.parents.includes(member('Father Example').id));
assert.equal(children.length,6,'Six children total, not six additional');
assert.equal(children.filter(p=>p.name.startsWith('Child ')).length,4,'Only four placeholders created');
assert(children.filter(p=>p.name.startsWith('Child ')).every(p=>p.parents.includes(member('New Partner').id)));
assert(d.querySelectorAll('.treeNode').length>=9);
assert(d.querySelector('#treeWorld svg path'),'Parent joint is drawn');
// Six-child generation is HORIZONTAL, not wrapped into extra rows.
const newKids=children.filter(p=>p.name.startsWith('Child '));
const kidY=newKids.map(p=>{
  const wrapper=d.querySelector('.forestPosition:has(.forestPerson[data-open="'+p.id+'"])');
  assert(wrapper,'Generated child must have a position in an ancestral tree');
  return parseFloat(wrapper.style.top);
});
assert(kidY.every(y=>y===kidY[0]),'Every added child in the same generation occupies exactly one horizontal row');
const kidX=newKids.map(p=>parseFloat(d.querySelector('.forestPosition:has(.forestPerson[data-open="'+p.id+'"])').style.left));
assert.equal(new Set(kidX).size,newKids.length,'Every child gets a distinct horizontal position');
const kidChartY=newKids.map(p=>parseFloat(d.querySelector('.treeNode[data-open="'+p.id+'"]').style.top));
assert(kidChartY.every(y=>y===kidChartY[0]),'Full Chart also keeps every child on the same horizontal generation');
assert(parseFloat(d.querySelector('.forestTree.forest-origin').style.width)>390,'Wide generation extends horizontally beyond phone width instead of wrapping');
console.log('✓ Couple adjacency, two-parent children and bulk generation');
openMember('Father Example');
click('[data-relative="brother"]');
submit('Uncle Example');
click('#closeModal');
assert.equal(positions('Uncle Example').y,positions('Father Example').y,'Uncle shares the same generation as father');
click('#menuToggle');
click('#menuClosest');
assert(d.querySelector('#closestSearch'),'Closest-relative wizard opens');
d.querySelector('#closestSearch').value='Uncle';
d.querySelector('#closestSearch').dispatchEvent(new Event('input',{bubbles:true}));
click('[data-pick-closest]');
d.querySelector('#closestRelation').value='son';
click('#closestContinue');
submit('Cousin Example','22/05/1993');
assert(member('Cousin Example').parents.includes(member('Uncle Example').id),'Distant relative attaches to selected uncle');
click('[data-rel-view]');
assert(!d.querySelector('#relationBanner').hidden,'Relationship-only banner visible');
assert(d.querySelector('#tree').classList.contains('chart-mode'),'Relationship path switches to full lineage chart');
assert(d.querySelector('#relationBanner').textContent.includes('father'),'Route must explain paternal relationship');
const restrictedCount=d.querySelectorAll('.treeNode').length;
assert(restrictedCount<data().length,'Relationship view hides unrelated people');
click('[data-full-tree]');
assert(d.querySelector('#relationBanner').hidden,'Back returns to full tree');
assert(d.querySelector('#tree').classList.contains('overview-mode'),'Back restores original Family layout');
assert(d.querySelectorAll('.treeNode').length>restrictedCount);
console.log('✓ Closest-relative wizard and relationship-only tree');

click('#menuToggle');click('#menuPaste');
assert(d.querySelector('#pastedDescription'),'Paste wizard opens');
d.querySelector('#pastedDescription').value='Name: Rohan Example\nDOB: 15041995\nRelationship: son of Uncle Example';
click('#analyzePasted');
assert(d.querySelector('#pasteForm'),'Parsed preview opens');
assert.equal(d.querySelector('#pasteForm input[name=name]').value,'Rohan Example');
assert.equal(d.querySelector('#pasteForm select[name=anchor]').value,member('Uncle Example').id);
assert.equal(d.querySelector('#pasteForm select[name=relationship]').value,'son');
d.querySelector('#pasteForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
assert(member('Rohan Example').parents.includes(member('Uncle Example').id));
assert.equal(member('Rohan Example').birth,'1995-04-15');
click('#closeModal');
console.log('✓ Pasted family data parses and links correct relative');


openMember('Child 3');
click('[data-edit]');
const edit=clickless('#memberForm');
edit.querySelector('[name=name]').value='Elder Ancestor';
edit.querySelector('[name=birth]').value='31101900';
edit.querySelector('#lifeStatus').value='departed';
edit.querySelector('#lifeStatus').dispatchEvent(new Event('change',{bubbles:true}));
assert.notEqual(edit.querySelector('#deathBox').style.display,'none');
edit.querySelector('[name=death]').value='02/11/1990';
edit.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
assert.equal(member('Elder Ancestor').birth,'1900-10-31');
assert.equal(member('Elder Ancestor').death,'1990-11-02');
assert.equal(member('Elder Ancestor').deceased,true);
assert(node('Elder Ancestor').textContent.includes('Soul departed'));
assert(node('Elder Ancestor').textContent.includes('31/10/1900'));
assert(node('Test Person').textContent.includes('Living'));
click('#closeModal');
console.log('✓ Deceased labels and actual lifespan, optional unknown dates');

click('#menuToggle');
const search=clickless('#menuSearch');
search.value='Elder Anc';
search.dispatchEvent(new Event('input',{bubbles:true}));
assert(clickless('[data-jump]').textContent.includes('Elder Ancestor'),'Menu search must find a person');
click('#menuToggle'); // should hide menu and return to the full-screen tree
assert(!d.body.classList.contains('menu-open'));
assert(d.querySelector('#tree').classList.contains('active'));

click('#menuToggle');
click('[data-view="history"]');
click('#newHistory');
const hist=clickless('#historyForm');hist.querySelector('[name=title]').value='Family remembered';
hist.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));
assert.equal(JSON.parse(dom.window.localStorage.getItem('shakhayein-history-v2')).length,1);
click('#menuToggle');click('[data-view="tree"]');
openMember('Elder Ancestor');
click('[data-delete]');
assert(d.querySelector('#modalTitle').textContent.startsWith('Delete Elder Ancestor'),'Single-member delete confirmation appears');
click('#cancelDeleteMember');
assert(data().some(p=>p.name==='Elder Ancestor'),'Cancel must preserve member');
click('[data-delete]');
click('#confirmDeleteMember');
assert(!data().some(p=>p.name==='Elder Ancestor'),'Single-member deletion must work');
assert(data().length>0,'Single delete must preserve other relatives');
console.log('✓ Search, family Bahi, single-person deletion');
click('#menuToggle');
click('#deleteMemberFromMenu');
assert(d.querySelector('#modalTitle').textContent.includes('Delete a family member'));
clickless('#pickMemberToDelete').value=member('Brother Example').id;
click('#proceedDeleteMember');
assert(d.querySelector('#modalTitle').textContent.includes('Delete Brother Example'));
click('#cancelDeleteMember');
assert(member('Brother Example'),'Cancel via menu keeps the person');
click('#closeModal');
click('#menuToggle');
click('#deleteMemberFromMenu');
clickless('#pickMemberToDelete').value=member('Brother Example').id;
click('#proceedDeleteMember');
click('#confirmDeleteMember');
assert(!data().some(p=>p.name==='Brother Example'),'Direct menu deletion works');

click('#menuToggle');
click('#deleteFamilyBtn');
assert(d.querySelector('#modalTitle').textContent.includes('Delete entire family'));
assert(clickless('#confirmDeleteAll').disabled,'Entire-family delete gated on typing DELETE');
clickless('#deletePhrase').value='delete';
clickless('#deletePhrase').dispatchEvent(new Event('input',{bubbles:true}));
assert(clickless('#confirmDeleteAll').disabled,'Incorrect phrase must not unlock delete');
clickless('#deletePhrase').value='DELETE';
clickless('#deletePhrase').dispatchEvent(new Event('input',{bubbles:true}));
assert(!clickless('#confirmDeleteAll').disabled);
click('#confirmDeleteAll');
assert.equal(data().length,0,'Whole family deleted');
assert.equal(JSON.parse(dom.window.localStorage.getItem('shakhayein-history-v2')||'[]').length,0,'Family Bahi erased');
assert(d.querySelector('#tree').classList.contains('active'),'Reset goes back to tree');
assert(d.querySelector('[data-start-tree]'),'After delete, user can start again');
assert.equal(errors.length,0,'JS runtime errors: '+errors.join('; '));
console.log('✓ Typed DELETE safeguard, all data reset, start-again screen');

dom.window.close();

// Popup only when opening the app with a living birthday in the next seven days
const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);
const birth='1980-'+String(tomorrow.getMonth()+1).padStart(2,'0')+'-'+String(tomorrow.getDate()).padStart(2,'0');
const popupDom=makeWindow(win=>{
 win.localStorage.setItem('kinship-family-v1',JSON.stringify([
 {id:'living1',name:'Birthday Tomorrow',birth,parents:[],spouses:[]},
 {id:'dead1',name:'Departed Relative',birth,parents:[],spouses:[],deceased:true}
 ]));
});
setTimeout(()=>{
 try{
 const popup=popupDom.window.document;
 assert(popup.querySelector('#tree').classList.contains('active'),'Existing family opens on tree');
 assert(popup.querySelector('#overviewViewport .forestPerson[data-open="living1"]')?.textContent.includes('Birthday Tomorrow'),'Existing birthday member is visible in the new Family view');
 assert(popup.querySelector('#birthdayWrap').classList.contains('open'),'Upcoming birthday popup opens on app launch');
 assert(popup.querySelector('#birthdayPopupList').textContent.includes('Birthday Tomorrow'));
 assert(!popup.querySelector('#birthdayPopupList').textContent.includes('Departed Relative'),'Deceased excluded from reminders');
 popup.querySelector('#closeBirthdays').click();
 assert(!popup.querySelector('#birthdayWrap').classList.contains('open'),'Birthday popup dismisses');
 assert.equal(errors.length,0,'JS runtime errors: '+errors.join('; '));
 console.log('✓ App-launch upcoming birthday popup and deceased exclusion');
 popupDom.window.close();
 }catch(e){console.error(e);process.exitCode=1;popupDom.window.close()}
},375);



// A 390px iPhone family with paternal and maternal siblings and a separate
// partner ancestry. Birth years below are TEST DATA, not actual family claims.
const mobileMembers=[
 {id:'f1',name:'Father Example',parents:[],spouses:['m1'],gender:'male',birth:'1958-06-01',birthOrder:'4'},
 {id:'m1',name:'Mother Example',parents:[],spouses:['f1'],gender:'female',birth:'1955-03-01',birthOrder:'2'},
 {id:'f2',name:'Father in Law',parents:[],spouses:['m2'],gender:'male',birth:''},
 {id:'m2',name:'Mother in Law',parents:[],spouses:['f2'],gender:'female',birth:''},
 {id:'p1',name:'Paternal Brother 1',parents:[],spouses:[],siblingOf:'f1',gender:'male',birth:'1948-01-01',birthOrder:'1'},
 {id:'p2',name:'Paternal Brother 2',parents:[],spouses:[],siblingOf:'f1',gender:'male',birth:'1951-01-01',birthOrder:'2'},
 {id:'p3',name:'Paternal Brother 3',parents:[],spouses:[],siblingOf:'f1',gender:'male',birth:'1954-01-01',birthOrder:'3'},
 {id:'p4',name:'Paternal Brother 4',parents:[],spouses:[],siblingOf:'f1',gender:'male',birth:'1963-01-01',birthOrder:'5'},
 {id:'p5',name:'Paternal Brother 5',parents:[],spouses:[],siblingOf:'f1',gender:'male',birth:'',birthOrder:'6'},
 {id:'mu',name:'Maternal Uncle Example',parents:[],spouses:[],siblingOf:'m1',gender:'male',birth:'',birthYear:'1952',birthOrder:'1'},
 {id:'self',name:'Self Example',parents:['f1','m1'],spouses:['wife'],gender:'male',birth:'1987-10-31'},
 {id:'wife',name:'Spouse Example',parents:['f2','m2'],spouses:['self'],gender:'female',birth:'1989-08-21'}
];
const narrowDom=makeWindow(win=>{
 Object.defineProperty(win,'innerWidth',{configurable:true,value:390});
 Object.defineProperty(win,'innerHeight',{configurable:true,value:844});
 win.localStorage.setItem('kinship-family-v1',JSON.stringify(mobileMembers));
 win.localStorage.setItem('shakhayein-self-id','self');
 win.HTMLElement.prototype.scrollTo=function(args){this.scrollLeft=args.left||0};
});
const nd=narrowDom.window.document;
const chartMember=id=>{
 const el=nd.querySelector('.treeNode.genePerson[data-open="'+id+'"]');
 assert(el,'Missing chart member '+id);
 return {x:parseFloat(el.style.left),y:parseFloat(el.style.top),el};
};
const within=(branch,id)=>{
 const el=branch.querySelector('.forestPosition:has(.forestPerson[data-open="'+id+'"])');
 assert(el,'Missing '+id+' from '+branch.dataset.forestFamily+' branch');
 return {x:parseFloat(el.style.left),y:parseFloat(el.style.top),el};
};
try {
 assert(nd.querySelector('#tree').classList.contains('overview-mode'),'Family forest is the default');
 const trees=nd.querySelectorAll('#forestRail .forestTree');
 assert.equal(trees.length,3,'Father, mother and partner must have independent ancestry trees');
 assert.deepEqual(Array.from(trees).map(x=>x.dataset.forestFamily),['origin','maternal','inlaws']);
 assert(trees[0].textContent.includes('Father Example'));
 assert(trees[1].textContent.includes('Mother Example'));
 assert(trees[2].textContent.includes('Father in Law'));
 const idsIn=branch=>Array.from(branch.querySelectorAll('.forestPerson')).map(x=>x.dataset.open);
 assert.deepEqual(new Set(idsIn(trees[0])),new Set(['f1','p1','p2','p3','p4','p5']),'Five brothers belong exclusively to paternal side');
 assert.deepEqual(new Set(idsIn(trees[1])),new Set(['m1','mu']),'Mother and maternal uncle are their own family');
 assert.deepEqual(new Set(idsIn(trees[2])),new Set(['f2','m2']),'Spouse ancestry remains independent');
 const fatherIds=['p1','p2','p3','f1','p4','p5'];
 const locations=fatherIds.map(id=>within(trees[0],id));
 assert(locations.every(p=>p.y===locations[0].y),'Five brothers and father stay in ONE generation row');
 assert(locations.every((p,i)=>i===0||p.x>locations[i-1].x),'Father and all brothers appear OLDEST to YOUNGEST');
 assert(parseFloat(trees[0].style.width)>390,'Large sibling generation scrolls sideways without wrapping');
 const maternalUncle=within(trees[1],'mu'),mother=within(trees[1],'m1');
 assert.equal(maternalUncle.y,mother.y,'Maternal uncle is on mother’s generation');
 assert(maternalUncle.x<mother.x,'Older maternal uncle appears to left of mother');
 const uncleCard=nd.querySelector('.forestPerson[data-open="mu"]');
 assert(uncleCard.textContent.includes('Maternal uncle'),'Maternal uncle role is explicit');
 assert(uncleCard.textContent.includes('1952'),'Approximate year is displayed without fake exact birthday');
 assert.equal(nd.querySelectorAll('.forestHousehold .forestPerson').length,2,'Joined household has exactly two partners');
 assert.equal(nd.querySelectorAll('#overviewViewport .forestPerson').length,mobileMembers.length,'No duplicate people in overview');
 const jumps=nd.querySelectorAll('.forestJump');
 assert.equal(jumps.length,3,'All three families have separate jump controls');
 jumps[1].click();
 assert(nd.querySelector('#overviewViewport .forestTree.forest-maternal'),'Maternal family jump remains available');
 uncleCard.click();
 assert(nd.querySelector('#modalWrap').classList.contains('open'),'Maternal uncle card opens its profile');
 nd.querySelector('#closeModal').click();
 nd.querySelector('#modeChart').click();
 assert(nd.querySelector('#tree').classList.contains('chart-mode'));
 const lanes=Array.from(nd.querySelectorAll('.chartLane')).map(x=>x.dataset.chartFamily);
 assert.deepEqual(lanes,['origin','maternal','household','inlaws'],'Chart preserves maternal ancestors independently');
 const chartFather=fatherIds.map(chartMember);
 assert(chartFather.every(p=>p.y===chartFather[0].y),'All paternal brothers are in the same chart generation');
 assert(chartFather.every((p,i)=>i===0||p.x>chartFather[i-1].x),'Chart displays brothers in chronological birth order');
 assert.equal(chartMember('mu').y,chartMember('m1').y,'Maternal uncle shares mother’s chart row');
 assert(chartMember('mu').x<chartMember('m1').x,'Maternal uncle is older than mother in chart');
 assert.equal(chartMember('self').y,chartMember('wife').y,'Spouses share the same generation');
 assert(chartMember('self').y>chartMember('f1').y,'Children belong below parents');
 assert(nd.querySelector('.geneChildDrop[data-child="self"]'),'Parent line connects both ancestral sides to child');
 assert(nd.querySelector('.geneSiblingLink'),'Recorded sibling connections are rendered');
 nd.querySelector('[data-chart-scope="origin"]').click();
 assert.deepEqual(Array.from(nd.querySelectorAll('.chartLane')).map(x=>x.dataset.chartFamily),['origin','maternal','household'],'My roots includes BOTH mother and father');
 nd.querySelector('[data-chart-scope="inlaws"]').click();
 assert.deepEqual(Array.from(nd.querySelectorAll('.chartLane')).map(x=>x.dataset.chartFamily),['household','inlaws']);
 nd.querySelector('[data-chart-scope="household"]').click();
 assert.deepEqual(Array.from(nd.querySelectorAll('.chartLane')).map(x=>x.dataset.chartFamily),['household']);
 nd.querySelector('[data-chart-scope="all"]').click();
 assert.equal(nd.querySelectorAll('.chartLane').length,4);
 nd.querySelector('#modeOverview').click();
 nd.querySelector('#skipSplash').click();
 console.log('✓ Maternal uncle separate, paternal five-brother oldest-to-youngest order, 3 ancestral trees');

 // Rank-only DOB entry remains editable; unknown exact DOB stays unknown.
 const m=nd.querySelector('.forestPerson[data-open="p5"]');
 m.click();nd.querySelector('[data-edit]').click();
 const form=nd.querySelector('#memberForm');
 assert.equal(form.querySelector('[name=birthOrder]').value,'6');
 assert.equal(form.querySelector('[name=birth]').value,'');
 form.querySelector('[name=birthOrder]').value='5';
 form.querySelector('[name=birthYear]').value='1965';
 form.dispatchEvent(new narrowDom.window.Event('submit',{bubbles:true,cancelable:true}));
 const stored=JSON.parse(narrowDom.window.localStorage.getItem('kinship-family-v1'));
 const manual=stored.find(x=>x.id==='p5');
 assert.equal(manual.birthOrder,'5');
 assert.equal(manual.birthYear,'1965');
 assert.equal(manual.birth,'','An estimated year must not invent an exact DOB');
 console.log('✓ Manual sibling rank / approximate year persist without fabricating DOB');
}finally { narrowDom.window.close() }
