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
 beforeParse(win){win.scrollTo=()=>{};win.alert=x=>alerts.push(x);win.confirm=()=>true;win.localStorage.setItem('shakhayein-chart-layout','full');if(before)before(win)}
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
const node=name=>{
 const p=member(name),selector='.treeNode[data-open="'+p.id+'"]',current=d.querySelector(selector);
 if(current)return current;
 // New design intentionally shows one ancestry branch at a time.
 const control=d.querySelector('#activeFamilySelect');
 for(const option of Array.from(control.options)){
  control.value=option.value;control.dispatchEvent(new Event('change',{bubbles:true}));
  const n=d.querySelector(selector);
  if(n)return n;
 }
 assert.fail('Person not found in any selectable family: '+name);
};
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
assert(d.querySelector('#enableNotifications'),'Settings must offer native iPhone notification permission');
assert(d.querySelector('#enableBirthdaysQuick'),'Birthday list has a quick enable action');
assert(d.querySelector('#testBirthdayNotification'),'Notifications can be tested on the phone');
assert(d.querySelector('#refreshBirthdayNotifications'),'Notification status can be refreshed');
assert.equal(typeof dom.window.shakhayeinNativeNotifications,'function','Native permission/scheduler status bridge is present');
dom.window.shakhayeinNativeNotifications({status:'enabled',count:4,detail:'Birthdays scheduled'});
assert(d.querySelector('#notificationStatus').textContent.includes('4 alerts scheduled'),'Notification status shows actual scheduled alert count');
assert(d.querySelector('#notificationStatusDetail').textContent.includes('Birthdays scheduled'),'Native alert status detail reaches UI');
dom.window.shakhayeinNativeNotifications({status:'denied',detail:'Open iPhone Settings'});
assert(d.querySelector('#notificationState').dataset.state==='denied','Denied permissions are clearly displayed');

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
assert(d.querySelector('#overviewViewport .forestPerson'),'One active family is rendered. JS errors: '+errors.join(' | '));
assert(d.querySelector('.forestPerson[data-open="'+member('Test Person').id+'"]'),'Household card links to the first person');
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
assert(d.querySelector('#overviewViewport .forestGeneration'),'Selected ancestral tree has its generation label');
assert(d.querySelector('#overviewViewport .forestTreeTop'),'Separate ancestral trees must have names');
assert(d.querySelector('#overviewViewport .forestTreeFooter')?.textContent.includes('descendants'),'Ancestral tree explicitly includes its descendants and partners');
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
const testPair=[member('Father Example').id,member('New Partner').id].sort().join(',');
assert(d.querySelector('.geneCoupleUnit.spouseUnit[data-couple="'+testPair+'"]'),
 'A new spouse immediately creates ONE surrounding couple rectangle even before any additional children');
assert(!d.querySelector('.geneCoupleUnit.spouseUnit[data-couple="'+testPair+'"]')?.classList.contains('potential'),
 'A recorded marriage is confirmed even before adding children');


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
assert(d.querySelectorAll('.treeNode').length>=7,'Selected paternal family shows its members without also rendering maternal or household nodes');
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
assert(parseFloat(d.querySelector('.forestTree.forest-origin').style.width)>390,'Wide sibling generation extends horizontally rather than wrapping');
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
const yearless='--'+String(tomorrow.getMonth()+1).padStart(2,'0')+'-'+String(tomorrow.getDate()).padStart(2,'0');
const popupDom=makeWindow(win=>{
 win.localStorage.setItem('kinship-family-v1',JSON.stringify([
 {id:'living1',name:'Birthday Tomorrow',birth,parents:[],spouses:[]},
 {id:'living2',name:'Birthday Year Unknown',birth:yearless,parents:[],spouses:[]},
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
 assert(popup.querySelector('#birthdayPopupList').textContent.includes('Birthday Year Unknown'),'Birthdays with no birth year appear in upcoming alerts');
 assert(popup.querySelector('#birthdayList').textContent.includes('Birth year unknown'),'Unknown birth years never show fake ages');
 assert(!popup.querySelector('#birthdayList').textContent.includes('Turning null'),'Unknown age must never display null');
 assert(!popup.querySelector('#birthdayPopupList').textContent.includes('Departed Relative'),'Deceased excluded from reminders');
 popup.querySelector('#closeBirthdays').click();
 assert(!popup.querySelector('#birthdayWrap').classList.contains('open'),'Birthday popup dismisses');
 assert.equal(errors.length,0,'JS runtime errors: '+errors.join('; '));
 console.log('✓ App-launch upcoming birthday popup and deceased exclusion');
 popupDom.window.close();
 }catch(e){console.error(e);process.exitCode=1;popupDom.window.close()}
},375);



// Regression: one family at a time, optional ages and partial birthday dates.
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
 win.HTMLElement.prototype.scrollTo=function(args){this.scrollLeft=args?.left||0};
});
const nd=narrowDom.window.document,ME=narrowDom.window.Event;
const memberWith=id=>{
 const saved=JSON.parse(narrowDom.window.localStorage.getItem('kinship-family-v1'));
 return saved.find(p=>p.id===id);
};
const choose=type=>{
 const option=[...nd.querySelector('#activeFamilySelect').options].find(o=>o.value.includes('-'+type+'-')||(type==='household'&&o.value==='gene-household'));
 assert(option,'Missing family choice '+type);
 const control=nd.querySelector('#activeFamilySelect');
 control.value=option.value;control.dispatchEvent(new ME('change',{bubbles:true}));
};
const forestNode=id=>{
 const n=nd.querySelector('.forestPerson[data-open="'+id+'"]');
 assert(n,'Missing visible person '+id);
 return n;
};
const position=id=>{
 const p=nd.querySelector('.forestPosition:has(.forestPerson[data-open="'+id+'"])');
 assert(p,'Missing positioned person '+id);
 return {x:parseFloat(p.style.left),y:parseFloat(p.style.top)};
};
const laneTypes=()=>[...nd.querySelectorAll('.chartLane')].map(x=>x.dataset.chartFamily);
try{
 assert(nd.querySelector('#tree').classList.contains('overview-mode'));
 assert.equal(nd.querySelectorAll('#forestRail .forestTree').length,1,'Only one ancestral tree is visible');
 assert.equal(nd.querySelector('#activeFamilySelect').options.length,6,'Father, Mother, Partner, maternal uncle, Extended and Household are available');
 assert.equal(nd.querySelector('#forestRail .forestTree').dataset.forestFamily,'origin');
 const brothers=['p1','p2','p3','f1','p4','p5'];
 const coords=brothers.map(position);
 assert(coords.every(c=>c.y===coords[0].y),'All brothers share one horizontal generation');
 assert(coords.every((c,i)=>i===0||c.x>coords[i-1].x),'Brothers ordered oldest to youngest');
 assert(!nd.querySelector('.forestPerson[data-open="mu"]'),'Maternal uncle is NOT mixed into father branch');
 assert(forestNode('self'),'User is a descendant in father’s own family tree');
 assert(forestNode('wife'),'Spouse appears next to user in father’s tree without importing her parents');
 assert(!nd.querySelector('.forestPerson[data-open="f2"]'),'Wife’s father is not imported into paternal ancestry');
 assert(!nd.querySelector('.forestPerson[data-open="m2"]'),'Wife’s mother remains separate');
 assert.equal(position('self').y,position('wife').y,'User and wife share the same generation');
 assert.equal(Math.abs(position('self').x-position('wife').x),162,'Marriage partners appear next to each other in family overview');
 assert(nd.querySelector('.forestTree').textContent.includes('Father Example'),'Father branch labeled');
 choose('maternal');
 assert.equal(nd.querySelectorAll('.forestTree').length,1,'Switching family replaces the tree');
 assert.equal(nd.querySelector('.forestTree').dataset.forestFamily,'maternal');
 const uncle=position('mu'),mother=position('m1');
 assert.equal(uncle.y,mother.y,'Maternal uncle belongs to mother generation');
 assert(uncle.x<mother.x,'Older uncle appears before mother');
 assert(forestNode('mu').textContent.includes('Maternal uncle'));
 assert(forestNode('self'),'Mother’s ancestry continues to user');
 assert(forestNode('wife'),'Mother’s ancestry continues to spouse');
 assert(forestNode('f1'),'Mother’s recorded co-parent appears, but paternal uncles do not');
 assert(!nd.querySelector('.forestPerson[data-open="p1"]'),'Mother’s family does not merge paternal brothers');
 assert(!nd.querySelector('.forestPerson[data-open="f2"]'),'Wife’s parents remain outside mother’s line');
 choose('inlaws');
 assert.equal(nd.querySelector('.forestTree').dataset.forestFamily,'inlaws');
 assert(forestNode('f2')&&forestNode('m2'),'Partner parents visible');
 assert(forestNode('self')&&forestNode('wife'),'Partner lineage includes wife and husband beneath her parents');
 assert.equal(position('self').y,position('wife').y,'Spouses share one row in partner ancestry');
 assert(!nd.querySelector('.forestPerson[data-open="f1"]'),'Husband’s father remains in his own ancestral tree');
 assert(!nd.querySelector('.forestPerson[data-open="f1"]'),'Father branch hidden');
 choose('household');
 assert(nd.querySelector('.forestHousehold'),'Shared household replaces ancestral tree');
 assert.equal(nd.querySelectorAll('#forestRail .forestTree').length,0);
 assert.equal(nd.querySelectorAll('.forestHousehold .forestPerson').length,2);
 // Extended family must show the bridge, not an isolated maternal uncle.
 choose('maternal-uncle');
 assert.equal(nd.querySelector('#forestRail .forestTree').dataset.forestFamily,'maternal-uncle','Maternal uncle has a dedicated independent family view');
 const uncleBridge=['f1','m1','mu','self','wife'];
 const unclePeople=Array.from(nd.querySelectorAll('#forestRail .forestPerson')).map(el=>el.dataset.open);
 assert.deepEqual(new Set(unclePeople),new Set(uncleBridge),'Maternal uncle view contains parents, uncle, self and wife');
 assert(nd.querySelector('.forestTree').textContent.includes('Maternal Uncle Example'),'Maternal uncle is the named branch focus');
 assert.equal(position('f1').y,position('m1').y,'Father is alongside mother in maternal uncle view');
 assert.equal(position('m1').y,position('mu').y,'Mother and her brother are in same generation');
 assert.equal(position('self').y,position('wife').y,'User and wife remain adjacent in next generation');
 assert(position('self').y>position('mu').y,'Descendants are beneath maternal uncle generation');
 assert(!unclePeople.includes('f2'),'Wife’s parents are not imported into maternal uncle tree');
 assert(!unclePeople.includes('p1'),'Father’s brothers are not imported');
 choose('extended');
 assert.equal(nd.querySelectorAll('#forestRail .forestTree').length,1,'Extended Family displays one coherent tree');
 assert.equal(nd.querySelector('.forestTree').dataset.forestFamily,'extended');
 const connected=['f1','m1','mu','self','wife'];
 const displayed=Array.from(nd.querySelectorAll('#forestRail .forestPerson')).map(p=>p.dataset.open);
 assert.deepEqual(new Set(displayed),new Set(connected),'Connected extended family includes both parents, maternal uncle, user and wife');
 assert(!displayed.includes('p1')&&!displayed.includes('f2'),'Paternal uncles and partner ancestors must not overwhelm extended view');
 assert.equal(position('f1').y,position('m1').y,'Mother and father are in same generation');
 assert.equal(position('m1').y,position('mu').y,'Maternal uncle shares generation with mother and father');
 assert(position('self').y>position('m1').y,'User appears in next generation');
 assert.equal(position('self').y,position('wife').y,'Wife appears beside user');
 assert.equal(Math.abs(position('self').x-position('wife').x),162,'User and spouse are adjacent cards');
 assert.equal(nd.querySelector('#activeFamilySelect').selectedOptions[0].textContent.includes('Extended Family'),true);
 choose('origin');
 nd.querySelector('#modeChart').click();
 assert.deepEqual(laneTypes(),['origin'],'Chart shows only the selected father family');
 assert.equal(nd.querySelectorAll('.treeNode.genePerson').length,9,'Father chart includes six paternal siblings plus mother, user and wife');
 choose('maternal');
 assert.deepEqual(laneTypes(),['maternal'],'Chart switches to mother family only');
 assert(nd.querySelector('.treeNode.genePerson[data-open="self"]'),'Chart includes user as mother’s descendant');
 assert(nd.querySelector('.treeNode.genePerson[data-open="wife"]'),'Chart includes wife via marriage');
 assert.equal(nd.querySelectorAll('.treeNode.genePerson').length,5,'Mother branch includes maternal uncle, both parents, user and wife');
 choose('inlaws');
 assert.deepEqual(laneTypes(),['inlaws'],'Chart switches to partner ancestry only');
 assert(nd.querySelector('.treeNode.genePerson[data-open="self"]'),'Partner chart includes husband');
 assert(nd.querySelector('.treeNode.genePerson[data-open="wife"]'),'Partner chart includes wife');
 assert(!nd.querySelector('.treeNode.genePerson[data-open="f1"]'),'Father not imported into in-laws chart');
 choose('maternal-uncle');
 assert.deepEqual(laneTypes(),['maternal-uncle'],'Chart switches to one maternal uncle family zone');
 const chartBridge=['f1','m1','mu','self','wife'];
 assert.deepEqual(new Set(Array.from(nd.querySelectorAll('.treeNode.genePerson')).map(el=>el.dataset.open)),new Set(chartBridge),'Chart also contains father, mother, uncle, self and wife');
 assert(nd.querySelector('.geneSiblingLink'),'Maternal uncle and mother connected as siblings');
 assert(nd.querySelector('.geneChildDrop[data-child="self"]'),'User linked to parents');
 assert(nd.querySelectorAll('.geneMarriageLink').length>=2,'Father/mother and user/wife marriage links');
 choose('household');
 assert.deepEqual(laneTypes(),['household'],'Chart switches to shared household only');
 choose('extended');
 assert.deepEqual(laneTypes(),['extended'],'Extended chart appears as a single family zone');
 assert.deepEqual(new Set(Array.from(nd.querySelectorAll('.treeNode.genePerson')).map(x=>x.dataset.open)),new Set(['f1','m1','mu','self','wife']),'Chart contains the same five connected members');
 assert(nd.querySelector('.geneSiblingLink'),'Maternal uncle and mother have a sibling connector');
 assert(nd.querySelector('.geneChildDrop[data-child="self"]'),'The user is connected to their parents');
 assert(nd.querySelectorAll('.geneMarriageLink').length>=2,'Parents and user/spouse have marriage links');
 nd.querySelector('#modeOverview').click();
 choose('origin');
 // Tapping the user in father's tree must not silently switch to household.
 forestNode('self').click();
 assert(nd.querySelector('#activeFamilySelect').value.includes('-origin-'),'Opening self keeps Father’s side selected');
 nd.querySelector('#closeModal').click();
 // Exact DOB unknown is allowed, and entering age later should automatically reorder.
 forestNode('p5').click();
 nd.querySelector('[data-edit]').click();
 const edit=nd.querySelector('#memberForm');
 assert.equal(edit.querySelector('[name=approxAge]').value,'');
 assert.equal(edit.querySelector('[name=birth]').value,'');
 edit.querySelector('[name=birthOrder]').value='6';
 edit.querySelector('[name=approxAge]').value='85';
 edit.dispatchEvent(new ME('submit',{bubbles:true,cancelable:true}));
 assert.equal(memberWith('p5').birth,'','Approx age never invents a full DOB');
 assert.equal(memberWith('p5').approxAge,'85');
 assert.equal(position('p5').x,Math.min(...brothers.map(id=>position(id).x)),'Updated age immediately moves oldest brother left');
 nd.querySelector('#closeModal').click();
 // A date of day/month ONLY triggers birthdays without a fake age or birth year.
 forestNode('p5').click();
 nd.querySelector('[data-edit]').click();
 const edit2=nd.querySelector('#memberForm');
 edit2.querySelector('[name=birth]').value='15/03';
 edit2.querySelector('[name=approxAge]').value='';
 edit2.querySelector('[name=birthYear]').value='';
 edit2.querySelector('[name=birthOrder]').value='';
 edit2.dispatchEvent(new ME('submit',{bubbles:true,cancelable:true}));
 assert.equal(memberWith('p5').birth,'--03-15');
 assert.equal(memberWith('p5').approxAge,'');
 assert(forestNode('p5').textContent.includes('15/03'),'Yearless birthday displays only day and month');
 assert(!forestNode('p5').textContent.includes('85'),'Removed age is not displayed');
 nd.querySelector('#closeModal').click();
 // No DOB, no approximate age, and no sibling rank are still valid.
 forestNode('p5').click();
 nd.querySelector('[data-edit]').click();
 const edit3=nd.querySelector('#memberForm');
 edit3.querySelector('[name=birth]').value='';
 edit3.querySelector('[name=approxAge]').value='';
 edit3.querySelector('[name=birthYear]').value='';
 edit3.querySelector('[name=birthOrder]').value='';
 edit3.dispatchEvent(new ME('submit',{bubbles:true,cancelable:true}));
 assert.equal(memberWith('p5').birth,'');
 assert.equal(memberWith('p5').birthYear,'');
 assert.equal(memberWith('p5').birthOrder,'');
 assert.equal(memberWith('p5').approxAge,'');
 assert(forestNode('p5'),'Unknown age person remains visible');
 nd.querySelector('#closeModal').click();
 nd.querySelector('#skipSplash').click();
 console.log('✓ Single family switcher, separated paternal/maternal/in-laws and optional age/yearless DOB');
}finally{narrowDom.window.close()}


// Relatives connected through real records must NEVER be called "unlinked".
// Truly unlinked people get a guided, non-destructive connection workflow.
const linkFixture=[
 {id:'dad',name:'Deavinder Sharma',gender:'male',birth:'1959-05-01',parents:[],spouses:['mom']},
 {id:'mom',name:'Rajni Sharma',gender:'female',birth:'1962-09-25',parents:[],spouses:['dad']},
 {id:'mamu',name:'Davinder Mehta',gender:'male',birth:'1957-02-02',parents:[],spouses:[],siblingOf:'mom'},
 {id:'self',name:'Alankar Sharma',gender:'male',birth:'1987-10-31',parents:['dad','mom'],spouses:['wife']},
 {id:'wife',name:'Payal Gupta',gender:'female',birth:'1989-08-21',parents:[],spouses:['self']},
 {id:'orphan',name:'Other Relative',gender:'female',birth:'--04-11',parents:[],spouses:['orphanSpouse']},
 {id:'orphanSpouse',name:'Other Relative Spouse',gender:'male',birth:'',parents:[],spouses:['orphan']}
];
const linkDom=makeWindow(win=>{
 Object.defineProperty(win,'innerWidth',{configurable:true,value:390});
 Object.defineProperty(win,'innerHeight',{configurable:true,value:844});
 win.localStorage.setItem('kinship-family-v1',JSON.stringify(linkFixture));
 win.localStorage.setItem('shakhayein-self-id','self');
 win.HTMLElement.prototype.scrollTo=function(args){this.scrollLeft=args?.left||0};
});
const ld=linkDom.window.document,LE=linkDom.window.Event;
const chooseLinkOption=(fragment)=>{
 const opt=Array.from(ld.querySelector('#activeFamilySelect').options).find(o=>o.value.includes(fragment));
 assert(opt,'Missing family option '+fragment);
 ld.querySelector('#activeFamilySelect').value=opt.value;
 ld.querySelector('#activeFamilySelect').dispatchEvent(new LE('change',{bubbles:true}));
};
try {
 const labels=Array.from(ld.querySelector('#activeFamilySelect').options).map(o=>o.textContent);
 assert(labels.some(label=>label.includes("Mother's brother")&&label.includes('Davinder Mehta')),'Actual maternal uncle is named correctly');
 assert(labels.some(label=>label.includes('Extended Family')),'Connected family bridge is available');
 assert.equal(labels.filter(label=>label.includes('Unlinked relatives')).length,1,'Only truly disconnected people appear under Unlinked');
 chooseLinkOption('maternal-uncle-');
 const mamuCards=Array.from(ld.querySelectorAll('#overviewViewport .forestPerson')).map(n=>n.dataset.open);
 assert.deepEqual(new Set(mamuCards),new Set(['dad','mom','mamu','self','wife']),'Maternal-uncle view shows father, mother, uncle, son and wife');
 assert(!mamuCards.includes('orphan'),'Unlinked stranger never appears in a real family tree');
 chooseLinkOption('forest-unlinked-all');
 assert.equal(ld.querySelectorAll('.forestTree').length,0,'Unlinked records are not rendered as a misleading ancestry chart');
 assert.equal(ld.querySelectorAll('.unlinkedRecord').length,2,'Related unlinked records remain visible together');
 assert(ld.querySelector('.unlinkedGuide').textContent.includes('not connected'),'Explain missing relationship accurately');
 assert(ld.querySelector('[data-link-existing="orphan"]'),'Each unlinked record can be connected');
 ld.querySelector('#modeChart').click();
 assert.equal(ld.querySelectorAll('.treeNode.genePerson').length,2,'Unlinked chart shows ONLY disconnected records');
 assert(!ld.querySelector('.treeNode.genePerson[data-open="self"]'),'Do not invent a line to the main family');
 assert(ld.querySelector('.chartUnlinkedGuide'),'Chart explains why no ancestor connector exists');
 ld.querySelector('#modeOverview').click();
 ld.querySelector('[data-link-existing="orphan"]').click();
 assert(ld.querySelector('#existingLinkAnchor'),'Connect wizard lists known family members');
 ld.querySelector('#existingLinkAnchor').value='mom';
 ld.querySelector('#existingLinkRelation').value='sister';
 ld.querySelector('#existingLinkSave').click();
 const saved=JSON.parse(linkDom.window.localStorage.getItem('kinship-family-v1'));
 assert.equal(saved.find(p=>p.id==='orphan').siblingOf,'mom','Relationship saved as a sibling of the mother');
 assert.deepEqual(saved.find(p=>p.id==='orphan').parents,[],'Existing parent records are not overwritten');
 assert.equal(saved.find(p=>p.id==='orphan').birth,'--04-11','Birthdays stay intact');
 assert(!Array.from(ld.querySelector('#activeFamilySelect').options).some(o=>o.value==='forest-unlinked-all'),
  'Unlinked category disappears once all records gain a real connection');
 const updatedChoice=Array.from(ld.querySelector('#activeFamilySelect').options).find(o=>o.value.includes('forest-maternal-'));
 assert(updatedChoice,'Maternal family choice still present');
 ld.querySelector('#activeFamilySelect').value=updatedChoice.value;
 ld.querySelector('#activeFamilySelect').dispatchEvent(new LE('change',{bubbles:true}));
 assert(ld.querySelector('.forestPerson[data-open="orphan"]'),'Previously unlinked member moves to maternal branch automatically');
 assert(ld.querySelector('.forestPerson[data-open="orphanSpouse"]'),'Their spouse stays linked beside them');
 assert.equal(errors.length,0,'Unlinked connection creates no JavaScript error: '+errors.join(' ; '));
 ld.querySelector('#closeModal').click();
 ld.querySelector('#skipSplash').click();
 console.log('✓ Unlinked chart: real maternal relatives classified correctly, missing links explicit, non-destructive wizard reconnects household');
}finally { linkDom.window.close() }


// Regression: both known parents must feed the same junction and sibling bus.
// An older record saved with one parent and a sole recorded spouse uses a
// visually marked possible co-parent without silently changing its data.
const coupleFixture=[
 {id:'deavinder',name:'Deavinder Sharma',parents:[],spouses:['rajni'],gender:'male',birth:''},
 {id:'rajni',name:'Rajni Sharma',parents:[],spouses:['deavinder'],gender:'female',birth:''},
 {id:'rajesh',name:'Rajesh Gupta',parents:[],spouses:['savita'],gender:'male',birth:''},
 {id:'savita',name:'Savita Gupta',parents:[],spouses:['rajesh'],gender:'female',birth:''},
 {id:'payal',name:'Payal Gupta',parents:['rajesh','savita'],spouses:['self'],gender:'female',birth:'1989-08-21'},
 {id:'ayush',name:'Ayush Gupta',parents:['rajesh'],spouses:[],gender:'male',birth:'1993-05-26'},
 {id:'self',name:'Alankar Sharma',parents:['deavinder','rajni'],spouses:['payal'],gender:'male',birth:'1987-10-31'}
];
const coupleDom=makeWindow(win=>{
 Object.defineProperty(win,'innerWidth',{configurable:true,value:390});
 Object.defineProperty(win,'innerHeight',{configurable:true,value:844});
 win.localStorage.setItem('kinship-family-v1',JSON.stringify(coupleFixture));
 win.localStorage.setItem('shakhayein-self-id','self');
 win.HTMLElement.prototype.scrollTo=function(args){this.scrollLeft=args?.left||0};
});
const cd=coupleDom.window.document;
try{
 const picker=cd.querySelector('#activeFamilySelect');
 const option=Array.from(picker.options).find(opt=>opt.value.includes('forest-inlaws-'));
 assert(option,'Partner ancestry selector exists');
 picker.value=option.value;
 picker.dispatchEvent(new coupleDom.window.Event('change',{bubbles:true}));
 const forest=cd.querySelector('.forestTree.forest-inlaws');
 assert(forest,'Partner family renders in Family view');
 const coupleSelector='[data-parent-couple="rajesh,savita"]';
 assert(forest.querySelector('.forestCoupleUnit'+coupleSelector),'Rajesh and Savita share one visible parent unit');
 assert.equal(forest.querySelectorAll('.forestParentLink.parentLeg[data-parents="rajesh,savita"]').length,2,
    'Both parent cards feed shared junction in Family view');
 assert(forest.querySelector('.forestJunction[data-family-junction="rajesh,savita"]'),'One visible joint parent node');
 assert.equal(forest.querySelectorAll('.forestParentLink.siblingBus[data-parents="rajesh,savita"]').length,1,
    'One sibling bus, not duplicate parent branches');
 assert(forest.querySelector('.forestChildDrop[data-child="payal"][data-parents="rajesh,savita"]'),
    'Payal is attached to both Rajesh and Savita');
 assert(forest.querySelector('.forestChildDrop[data-child="ayush"][data-parents="rajesh,savita"]'),
    'Ayush is attached to the same parent couple');
 const payalPos=forest.querySelector('.forestPosition:has(.forestPerson[data-open="payal"])');
 const ayushPos=forest.querySelector('.forestPosition:has(.forestPerson[data-open="ayush"])');
 assert.equal(parseFloat(payalPos.style.top),parseFloat(ayushPos.style.top),'Siblings remain in the same generation');
 assert(forest.querySelector('.forestCoupleUnit.potential'),'Older single-parent data is visually marked as needing co-parent confirmation');
 assert.deepEqual(JSON.parse(coupleDom.window.localStorage.getItem('kinship-family-v1')).find(p=>p.id==='ayush').parents,
    ['rajesh'],'Visual suggestion does not silently overwrite recorded parent data');
 cd.querySelector('#modeChart').click();
 const chart=cd.querySelector('#treeWorld');
 assert(chart.querySelector('.geneCoupleUnit'+coupleSelector),'Chart mode also groups both parents in one unit');
 assert.equal(chart.querySelectorAll('.geneParentLink.parentLeg[data-parents="rajesh,savita"]').length,2,
    'Rajesh AND Savita both feed the shared parent junction');
 assert(chart.querySelector('.geneJunction[data-family-junction="rajesh,savita"]'),'Chart junction is visually drawn');
 assert.equal(chart.querySelectorAll('.geneParentLink.siblingBus[data-parents="rajesh,savita"]').length,1);
 assert(chart.querySelector('.geneChildDrop[data-child="payal"][data-parents="rajesh,savita"]'));
 assert(chart.querySelector('.geneChildDrop[data-child="ayush"][data-parents="rajesh,savita"]'));
 assert(!chart.querySelector('.geneChildDrop[data-child="ayush"][data-parents="rajesh"]'),
    'Ayush must not look as if only Rajesh connects to him');
 const parents=[...chart.querySelectorAll('.treeNode.genePerson')].filter(el=>['rajesh','savita'].includes(el.dataset.open));
 assert.equal(parents.length,2);
 assert.equal(parents[0].style.top,parents[1].style.top);
 const kids=[...chart.querySelectorAll('.treeNode.genePerson')].filter(el=>['payal','ayush'].includes(el.dataset.open));
 assert.equal(kids[0].style.top,kids[1].style.top);
 cd.querySelector('#skipSplash').click();
 console.log('✓ Rajesh and Savita both feed shared parent junction and one sibling bus to Payal and Ayush in both views');
}finally{coupleDom.window.close()}


// Large family visual hierarchy: the default chart shows one couple and their
// direct children, rather than shrinking a 25-person, 3-generation forest.
const bigFamily=[
 {id:'deav',name:'Deavinder Sharma',gender:'male',birth:'1954-05-01',parents:[],spouses:['rajni'],siblingOf:''},
 {id:'rajni',name:'Rajni Sharma',gender:'female',birth:'1958-09-25',parents:[],spouses:['deav']},
 {id:'alankar',name:'Alankar Sharma',gender:'male',birth:'1987-10-31',parents:['deav','rajni'],spouses:['payal']},
 {id:'payal',name:'Payal Gupta',gender:'female',birth:'1989-08-21',parents:[],spouses:['alankar']},
 {id:'shobhit',name:'Shobhit Sharma',gender:'male',birth:'1990-03-10',parents:['deav','rajni'],spouses:[]},
 {id:'baby',name:'Young Family Member',gender:'female',birth:'--12-03',parents:['alankar','payal'],spouses:[]}
];
for(let i=1;i<=5;i++){
 const u='uncle'+i,a='aunt'+i,c='cousin'+i,b='branchbaby'+i;
 bigFamily.push({id:u,name:'Paternal Uncle '+i,gender:'male',birth:(1947+i)+'-01-01',
  parents:[],spouses:[a],siblingOf:'deav'});
 bigFamily.push({id:a,name:'Paternal Aunt '+i,gender:'female',birth:(1950+i)+'-03-20',
  parents:[],spouses:[u]});
 bigFamily.push({id:c,name:'Cousin '+i,gender:'male',birth:(1980+i)+'-11-01',
  parents:[u,a],spouses:[]});
 bigFamily.push({id:b,name:'Grandchild '+i,gender:'female',birth:'--07-04',
  parents:[c],spouses:[]});
}
const bigDom=makeWindow(win=>{
 Object.defineProperty(win,'innerWidth',{configurable:true,value:390});
 Object.defineProperty(win,'innerHeight',{configurable:true,value:844});
 win.localStorage.setItem('kinship-family-v1',JSON.stringify(bigFamily));
 win.localStorage.setItem('shakhayein-self-id','alankar');
 win.localStorage.setItem('shakhayein-tree-mode','chart');
 win.localStorage.setItem('shakhayein-chart-layout','auto');
 win.localStorage.setItem('shakhayein-horizontal-forest-v1','yes');
 win.HTMLElement.prototype.scrollTo=function(args){this.scrollLeft=args?.left||0};
});
const bd=bigDom.window.document,BE=bigDom.window.Event;
try{
 assert(bigFamily.length>=25,'Simulates at least 25 people');
 assert.equal(bd.querySelector('#tree').classList.contains('chart-mode'),true,'Chart opens on larger-family fixture');
 assert(bd.querySelector('#chartExploreBar').classList.contains('entire')===false,
  'Chart automatically chooses Family Focus for large branches');
 assert(bd.querySelector('#chartFocusMode').classList.contains('active'),'One family is the default reading mode');
 assert.equal(bd.querySelector('#chartFocusMode').getAttribute('aria-pressed'),'true');
 const groupOptions=[...bd.querySelector('#chartFamilyGroup').options];
 assert(groupOptions.length>=7,'Provides separate group navigation rather than flattening 25 family members');
 assert(groupOptions.some(x=>x.textContent.includes('Deavinder Sharma')&&x.textContent.includes('Rajni Sharma')),
  'Father and mother have a clearly labeled family unit');
 assert(groupOptions.some(x=>x.textContent.includes('Paternal Uncle')),
  'Other paternal couples appear as selectable family groups');
 const first=bd.querySelector('#chartFamilyGroup').selectedOptions[0]?.textContent||'';
 assert(first.includes('Deavinder')&&first.includes('Rajni'),'Default group shows the parent couple that connects directly to user');
 const shown=[...bd.querySelectorAll('#treeWorld .treeNode.genePerson')].map(x=>x.dataset.open);
 assert.deepEqual(new Set(shown),new Set(['deav','rajni','alankar','payal','shobhit']),
  'Focus contains only the two parents, their children, and direct child spouse');
 assert(!shown.includes('uncle1'),'Other uncle families are not cluttering the focused view');
 assert(bd.querySelector('[data-parent-couple="deav,rajni"]'),'Focus shows one prominent two-parent box');
 assert(bd.querySelector('.geneCoupleUnit.spouseUnit[data-couple="deav,rajni"]'),
  'Father Deavinder and mother Rajni are one married couple unit');
 assert(bd.querySelector('.geneCoupleUnit.spouseUnit[data-couple="alankar,payal"]'),
  'Married son Alankar and Payal are one separate couple unit on children row');
 const pairNode=bd.querySelector('.geneCoupleUnit.spouseUnit[data-couple="alankar,payal"]');
 const spouseA=bd.querySelector('.treeNode[data-open="alankar"]'),spouseB=bd.querySelector('.treeNode[data-open="payal"]');
 assert(spouseA&&spouseB&&spouseA.style.top===spouseB.style.top,
  'Alankar and spouse occupy the same row');
 assert(parseFloat(pairNode.style.left)<parseFloat(spouseA.style.left)&&
        parseFloat(pairNode.style.left)<parseFloat(spouseB.style.left),
  'Couple rectangle contains both names rather than one individual');
 assert(bd.querySelectorAll('.geneCoupleUnit.spouseUnit').length>=2,
  'Parents AND married children are enclosed, regardless of whether they have children');
 assert.equal(bd.querySelectorAll('.geneParentLink.parentLeg[data-parents="deav,rajni"]').length,2,
  'Both parents share one junction');
 assert(bd.querySelectorAll('.geneParentLink.siblingBus[data-parents="deav,rajni"]').length===1,
  'One sibling bus for all children');
 assert(bd.querySelector('.geneChildDrop[data-child="alankar"]'));
 assert(bd.querySelector('.geneChildDrop[data-child="shobhit"]'));
 assert(bd.querySelector('[data-focus-child="alankar"]'),'Child family can be explored without showing every generation');
 const focusedWidth=parseFloat(bd.querySelector('#treeWorld').style.width);
 assert(focusedWidth<1400,'Focus is a compact readable segment, not the width of the complete tree');
 bd.querySelector('#chartNextFamily').click();
 const after=bd.querySelector('#chartFamilyGroup').value;
 assert(after!==groupOptions[0].value,'Next control navigates to a different couple family');
 assert.equal(bd.querySelectorAll('#treeWorld .chartFocusDescription').length,1,'Next family replaces prior focused branch');
 bd.querySelector('#chartFocusMode').click();
 const groupChoice=[...bd.querySelector('#chartFamilyGroup').options].find(x=>x.textContent.includes('Deavinder Sharma'));
 bd.querySelector('#chartFamilyGroup').value=groupChoice.value;
 bd.querySelector('#chartFamilyGroup').dispatchEvent(new BE('change',{bubbles:true}));
 bd.querySelector('[data-focus-child="alankar"]').click();
 assert(bd.querySelector('.chartFocusDescription').textContent.includes('Alankar Sharma'),
  'Explore descendants drills from parental family into child’s couple');
 assert(bd.querySelector('#treeWorld .treeNode[data-open="baby"]'),'Grandchild visible only after drilling into next generation');
 bd.querySelector('#chartEntireMode').click();
 assert(bd.querySelector('#chartExploreBar').classList.contains('entire'),'Entire tree is visibly selected as secondary mode');
 assert(bd.querySelectorAll('#treeWorld .treeNode.genePerson').length>19,
  'Full tree remains available by explicit request');

 // Hierarchical spatial ownership: a child must be placed beneath THEIR parent
 // couple, never at an unrelated position in a flat generation-wide row.
 const getCard=id=>{
  const el=bd.querySelector('#treeWorld .treeNode.genePerson[data-open="'+id+'"]');
  assert(el,'Missing full-chart card '+id);
  return {x:parseFloat(el.style.left),y:parseFloat(el.style.top)};
 };
 const middle=ids=>ids.reduce((sum,id)=>sum+getCard(id).x+90,0)/ids.length;
 const coupleCenters=[],childCenters=[];
 for(let i=1;i<=5;i++){
  const uncle='uncle'+i,aunt='aunt'+i,cousin='cousin'+i,grandchild='branchbaby'+i;
  const spouseGap=Math.abs(getCard(uncle).x-getCard(aunt).x);
  assert.equal(spouseGap,208,'Spouses '+i+' must occupy adjacent cards in one unit');
  assert.equal(getCard(uncle).y,getCard(aunt).y,'Spouses '+i+' share a generation');
  const coupleX=middle([uncle,aunt]),childX=middle([cousin]),grandX=middle([grandchild]);
  assert(Math.abs(coupleX-childX)<1,'Uncle '+i+' child must be centered DIRECTLY beneath the correct parent couple');
  assert(Math.abs(childX-grandX)<1,'Grandchild '+i+' must be centered below their own parent');
  assert(getCard(cousin).y>getCard(uncle).y,'Each child belongs in a lower generation');
  assert(getCard(grandchild).y>getCard(cousin).y,'Grandchildren descend from their own parent');
  coupleCenters.push(coupleX);
  childCenters.push(childX);
 }
 assert(coupleCenters.every((x,i)=>i===0||x>coupleCenters[i-1]),
   'Uncle and spouse family groups progress horizontally without crossing');
 assert(childCenters.every((x,i)=>i===0||x>childCenters[i-1]),
   'Each family child is under its correct parent group, never re-sorted across unrelated groups');
 assert(Math.abs(middle(['deav','rajni'])-middle(['alankar','shobhit']))<140,
   'Children of Deavinder and Rajni remain centered beneath them, not redistributed to other couples');
 console.log('✓ Full chart has true parent-owned subtrees: five couples, five children and five grandchildren vertically aligned');

 assert(bd.querySelector('.geneCoupleUnit.spouseUnit[data-couple="deav,rajni"]'),
  'Full tree boxes married parents');
 assert(bd.querySelector('.geneCoupleUnit.spouseUnit[data-couple="alankar,payal"]'),
  'Full tree also boxes married descendants');
 assert(bd.querySelector('.geneCoupleUnit.spouseUnit[data-couple="aunt1,uncle1"]'),
  'Every uncle and aunt couple gets its own rectangle');
 assert(bd.querySelector('#chartEntireMode').getAttribute('aria-pressed')==='true');
 bd.querySelector('#chartFocusMode').click();
 assert.equal(bd.querySelector('#chartFocusMode').getAttribute('aria-pressed'),'true');
 assert(bd.querySelectorAll('#treeWorld .treeNode.genePerson').length<8,'Focus restores a readable limited number of cards');
 assert.equal(bigDom.window.localStorage.getItem('shakhayein-chart-layout'),'focus',
  'Manually selected Focus mode is remembered');
 // The rectangle must appear immediately when a spouse is added to a child
 // who has no children of their own.
 const picker=bd.querySelector('#chartFamilyGroup');
 picker.value=groupChoice.value;
 picker.dispatchEvent(new BE('change',{bubbles:true}));
 const shobhitCard=bd.querySelector('#treeWorld .treeNode[data-open="shobhit"]');
 assert(shobhitCard,'Brother card is present beneath parents');
 shobhitCard.click();
 const spouseControl=bd.querySelector('[data-relative="spouse"]');
 assert(spouseControl,'Can add spouse from brother profile');
 spouseControl.click();
 const spouseForm=bd.querySelector('#memberForm');
 spouseForm.querySelector('[name=name]').value='Shobhit Partner';
 spouseForm.dispatchEvent(new BE('submit',{bubbles:true,cancelable:true}));
 const recent=JSON.parse(bigDom.window.localStorage.getItem('kinship-family-v1'));
 const newSpouse=recent.find(p=>p.name==='Shobhit Partner');
 assert(newSpouse,'New spouse saved into the correct family');
 const shobhitRecord=recent.find(p=>p.id==='shobhit');
 assert(shobhitRecord.spouses.includes(newSpouse.id),'Married record stores spouse in relationship data');
 assert(!recent.some(p=>p.parents.includes(newSpouse.id)),'Spouse has no children yet');
 const newPair=['shobhit',newSpouse.id].sort().join(',');
 assert(bd.querySelector('.geneCoupleUnit.spouseUnit[data-couple="'+newPair+'"]'),
  'Adding spouse immediately groups Shobhit and partner in one rectangle');
 bd.querySelector('#closeModal').click();
 bd.querySelector('#modeOverview').click();
 assert(bd.querySelector('.forestCoupleUnit.spouseUnit[data-couple="'+newPair+'"]'),
  'Family overview also automatically groups newly married partners');

 // The second visual mode shares the exact same parent-owned geometry.
 const forest=bd.querySelector('#overviewViewport .forestBoard');
 assert(forest,'Family overview uses the same hierarchical subtree engine');
 function getForest(id){
  const el=forest.querySelector('.forestPosition:has(.forestPerson[data-open="'+id+'"])');
  assert(el,'Missing Family-mode card '+id);
  return {x:parseFloat(el.style.left),y:parseFloat(el.style.top)};
 }
 for(let i=1;i<=5;i++){
  const u=getForest('uncle'+i),a=getForest('aunt'+i),
        child=getForest('cousin'+i),grand=getForest('branchbaby'+i);
  const coupleX=(u.x+a.x)/2+75;
  assert(Math.abs(child.x+75-coupleX)<1,'Family view: cousin '+i+' must be directly under the matching uncle and aunt');
  assert(Math.abs(grand.x-child.x)<1,'Family view: grandchild '+i+' directly under their parent');
  assert(child.y>u.y&&grand.y>child.y,'Family overview respects generations');
 }
 console.log('✓ Family overview also aligns each cousin directly under own uncle/aunt and each grandchild under own parent');

 bd.querySelector('#modeChart').click();

 bd.querySelector('#skipSplash').click();
 console.log('✓ 25-member family defaults to couple-focused reading; adjacent group and descendant navigation; full tree stays optional');
}finally{bigDom.window.close()}


// Family printable PDF + AirPrint payload and retroactive sibling-parent inference.
// The report is generated from *full saved data*, never the clipped viewport.
const printingMessages=[];
const printMembers=[
 {id:'mulakh',name:'Mulakh Raj Sharma',gender:'male',birth:'1930-04-11',parents:[],spouses:[]},
 {id:'deav',name:'Deavinder Sharma',gender:'male',birth:'1955-11-09',parents:['mulakh'],spouses:['rajni']},
 {id:'rajni',name:'Rajni Sharma',gender:'female',birth:'1957-09-25',parents:[],spouses:['deav']},
 {id:'satish',name:'Satish Sharma',gender:'male',birth:'1952-02-01',parents:[],spouses:[],siblingOf:'deav'},
 {id:'prem',name:'Prem Sharma',gender:'male',birth:'1959-09-10',parents:[],spouses:[],siblingOf:'deav'},
 {id:'shiv',name:'Shiv Sharma',gender:'male',birth:'1961-10-09',parents:[],spouses:[],siblingOf:'satish'},
 {id:'alankar',name:'Alankar Sharma',gender:'male',birth:'1987-10-31',parents:['deav','rajni'],spouses:['payal']},
 {id:'payal',name:'Payal Gupta',gender:'female',birth:'--08-21',parents:[],spouses:['alankar']}
];
for(let i=1;i<=6;i++)printMembers.push({id:'kid'+i,name:'Child '+i,
 gender:i%2?'male':'female',birth:i===1?'--12-03':'199'+i+'-07-21',
 parents:['alankar','payal'],spouses:[]});
const printDom=makeWindow(win=>{
 win.localStorage.setItem('kinship-family-v1',JSON.stringify(printMembers));
 win.localStorage.setItem('shakhayein-self-id','alankar');
 win.webkit={messageHandlers:{shakhayein:{postMessage:m=>printingMessages.push(m)}}};
});
const prd=printDom.window.document,PE=printDom.window.Event;
const printSaved=()=>JSON.parse(printDom.window.localStorage.getItem('kinship-family-v1'));
try{
 const migrated=printSaved();
 ['satish','prem','shiv'].forEach(id=>{
  assert(migrated.find(p=>p.id===id).parents.includes('mulakh'),
   'Mulakh parent relationship propagates across brother-of links, including chained brothers: '+id);
 });
 assert(migrated.find(p=>p.id==='alankar').parents.includes('deav'),
  'No parent relationship was overwritten');
 const indexSel=prd.querySelector('#activeFamilySelect');
 const originOpt=[...indexSel.options].find(o=>o.value.includes('forest-origin-'));
 assert(originOpt,'Selected father side remains available');
 indexSel.value=originOpt.value;indexSel.dispatchEvent(new PE('change',{bubbles:true}));
 prd.querySelector('#modeChart').click();
 const chart=prd.querySelector('#treeWorld');
 ['deav','satish','prem','shiv'].forEach(id=>{
  assert(chart.querySelector('.treeNode.genePerson[data-open="'+id+'"]'),
    'All brothers are visible in the same father-side chart: '+id);
  assert(chart.querySelector('.geneChildDrop[data-child="'+id+'"]'),
    'Each brother has a connector down from Mulakh: '+id);
 });
 assert(prd.querySelector('#menuPrintTree'),'Print option in main menu');
 assert(prd.querySelector('#menuSaveTreePDF'),'PDF save option in main menu');
 prd.querySelector('#menuPrintTree').click();
 assert(prd.querySelector('#treeExportScope'),'Print dialog has selected/all scope');
 assert(prd.querySelector('#treeExportScope').value==='current');
 prd.querySelector('#createTreeExport').click();
 assert.equal(printingMessages.filter(x=>x.kind==='treeExport').length,1,
   'Print opens native iOS export bridge once');
 let request=printingMessages.find(x=>x.kind==='treeExport');
 assert.equal(request.destination,'print');
 assert.equal(request.document.scope,'current');
 assert.equal(request.document.sections.length,1,'Selected family export includes exactly one branch');
 assert(request.document.sections[0].groups.length>=2,'Selected export includes generations of couples and descendants');
 let ancestor=request.document.sections[0].groups.find(g=>
  g.parents.some(p=>p.id==='mulakh'));
 assert(ancestor,'Mulakh family receives a printable parental group');
 ['deav','satish','prem','shiv'].forEach(id=>
  assert(ancestor.children.some(ch=>ch.id===id),'Printed family includes child '+id));
 const docPerson=request.document.sections[0].groups.flatMap(g=>g.children.concat(g.parents)).find(p=>p.id==='payal');
 assert(docPerson&&docPerson.birth.includes('year unknown'),'Yearless birthdays are preserved in PDFs');
 prd.querySelector('#menuSaveTreePDF').click();
 assert(prd.querySelector('#treeExportScope'),'PDF save opens scope selection');
 prd.querySelector('#treeExportScope').value='all';
 prd.querySelector('#createTreeExport').click();
 const reports=printingMessages.filter(x=>x.kind==='treeExport');
 assert.equal(reports.length,2);
 assert.equal(reports[1].destination,'share','Save as PDF opens iPhone Save to Files share sheet');
 assert.equal(reports[1].document.scope,'all','All family branches option prints the entire register');
 assert(reports[1].document.sections.length>=2,'All-family export includes multiple ancestral branches');
 const last=reports[1].document.sections.flatMap(x=>x.groups).find(g=>
  g.parents.some(p=>p.id==='alankar')&&g.parents.some(p=>p.id==='payal'));
 assert(last&&last.children.length===6,'Family with six children is exported without clipping');
 assert(require('node:fs').readFileSync('ios/Shakhayein/ShakhayeinApp.swift','utf8').includes('UIGraphicsPDFRenderer'),
  'iPhone contains native vector PDF renderer');
 assert(require('node:fs').readFileSync('ios/Shakhayein/ShakhayeinApp.swift','utf8').includes('UIPrintInteractionController'),
  'iPhone contains native AirPrint interface');
 prd.querySelector('#skipSplash').click();
 console.log('✓ Export both current and all family branches to iPhone vector PDF; print captures all children and shared grandfather');
}finally {printDom.window.close()}

// Conflicting known fathers must NOT be overwritten by inferred sibling parents.
const halfMembers=[
 {id:'a',name:'A',gender:'male',parents:['fatherA'],spouses:[],siblingOf:'b'},
 {id:'b',name:'B',gender:'male',parents:['fatherB'],spouses:[],siblingOf:''},
 {id:'c',name:'C',gender:'male',parents:[],spouses:[],siblingOf:'b'},
 {id:'fatherA',name:'Father A',gender:'male',parents:[],spouses:[]},
 {id:'fatherB',name:'Father B',gender:'male',parents:[],spouses:[]}
];
const halfDom=makeWindow(win=>{
 win.localStorage.setItem('kinship-family-v1',JSON.stringify(halfMembers));
 win.localStorage.setItem('shakhayein-self-id','b');
});
const afterHalf=JSON.parse(halfDom.window.localStorage.getItem('kinship-family-v1'));
assert.deepEqual(afterHalf.find(p=>p.id==='a').parents,['fatherA'],'Known different father preserved');
assert.deepEqual(afterHalf.find(p=>p.id==='b').parents,['fatherB'],'Other known father preserved');
assert.deepEqual(afterHalf.find(p=>p.id==='c').parents,[],'Conflicting sibling fathers do not infer a false parent');
halfDom.window.close();
console.log('✓ Explicit sibling parent propagation respects conflicting half-sibling records');
