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
assert(d.querySelector('#overviewViewport .familyPerson'),'Person should appear on the clean overview after saving');
assert(d.querySelector('.familyPerson[data-open="'+member('Test Person').id+'"]'),'Overview cards link to the correct person');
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
assert(d.querySelectorAll('#overviewViewport .generationGroup').length>=2,'Multiple generations should be visually separated in Family view');
assert(d.querySelector('#overviewViewport .branchTop'),'Family branches need clear names and counts');
assert(d.querySelector('#overviewViewport .familyBranchContinuations'),'Household should link to descendants without long crossing lines');
assert(d.querySelector('#treeWorld svg path'),'Tree has visible connecting branches');
const zoomBefore=parseInt(d.querySelector('#zoomLevel').textContent,10);
click('#zoomUpFloat');
assert(parseInt(d.querySelector('#zoomLevel').textContent,10)>zoomBefore,'Zoom in should increase scale');
click('#zoomDownFloat');click('#zoomFitFloat');
assert(d.querySelector('#treePan').style.width.includes('px'),'Scroll area width changes with scale');
openMember('Father Example');
assert(node('Father Example').classList.contains('selected'),'Selected member highlight visible');
click('#closeModal');
const generation=d.querySelector('.generationLabel');
assert(generation,'Generation label is rendered and clickable');
generation.click();
assert(d.querySelector('#generationForm'),'Generation title editor should open');
d.querySelector('#generationForm input[name=name]').value='Founding Generation';
d.querySelector('#generationForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
assert(d.querySelector('.generationLabel').textContent.includes('Founding Generation'),'Custom generation label displayed');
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
assert.equal(Math.abs(partner.x-positions('Father Example').x),176,'Spouses must appear side by side');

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
 assert.equal(popup.querySelector('.treeNode')?.textContent.includes('Birthday Tomorrow'),true,'Existing family opens on tree');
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



// Narrow iPhone viewport: two separate parent couples and their married children.
// The view must keep the couples readable without squeezing four cards into a single row.
const mobileMembers=[
 {id:'f1',name:'Deavinder Sharma',parents:[],spouses:['m1'],gender:'male',birth:''},
 {id:'m1',name:'Rajni Sharma',parents:[],spouses:['f1'],gender:'female',birth:''},
 {id:'f2',name:'Rajesh Gupta',parents:[],spouses:['m2'],gender:'male',birth:''},
 {id:'m2',name:'Savita Gupta',parents:[],spouses:['f2'],gender:'female',birth:''},
 {id:'uncle',name:'Satish Sharma',parents:[],spouses:[],siblingOf:'f1',gender:'male',birth:'',deceased:true},
 {id:'self',name:'Alankar Sharma',parents:['f1','m1'],spouses:['wife'],gender:'male',birth:'1987-10-31'},
 {id:'wife',name:'Payal Gupta',parents:['f2','m2'],spouses:['self'],gender:'female',birth:'1989-08-21'}
];
const narrowDom=makeWindow(win=>{
 Object.defineProperty(win,'innerWidth',{configurable:true,value:390});
 Object.defineProperty(win,'innerHeight',{configurable:true,value:844});
 win.localStorage.setItem('kinship-family-v1',JSON.stringify(mobileMembers));
 win.localStorage.setItem('shakhayein-self-id','self');
});
const nd=narrowDom.window.document;
const box=name=>{
 const person=mobileMembers.find(p=>p.name===name);
 const el=nd.querySelector('.treeNode[data-open="'+person.id+'"]');
 assert(el,'Mobile tree is missing '+name);
 return {x:parseFloat(el.style.left),y:parseFloat(el.style.top),el};
};
try{
 assert(nd.querySelector('#tree').classList.contains('active'));
assert(nd.querySelector('#tree').classList.contains('overview-mode'));
const viewSections=nd.querySelectorAll('#overviewViewport .branchSection');
assert.equal(viewSections.length,3,'Seven-person family must show exactly three distinct branch sections');
assert.deepEqual(Array.from(viewSections).map(x=>x.getAttribute('data-type')),['origin','inlaws','household'],'Family overview follows paternal, in-law, household order');
assert(viewSections[0].textContent.includes('Satish Sharma'),'Paternal uncle stays in first branch');
assert(viewSections[1].textContent.includes('Gupta'),'Gupta in-laws have own branch');
assert(viewSections[2].textContent.includes('Alankar'),'You and spouse appear together');
assert(nd.querySelectorAll('#overviewViewport .familyPerson').length===7,'All people appear as tappable overview cards');
assert(nd.querySelectorAll('#overviewViewport .familyUnit.paired').length===3,'Three partner pairs are visually grouped');
assert(nd.querySelectorAll('#overviewViewport .coupleKnot').length===3,'Each couple has a subtle relationship connector');
assert(nd.querySelector('#overviewViewport .familyUnit.solo .familyPerson[data-open="uncle"]'),'Satish is displayed as a centered sibling below his father’s couple');
assert(nd.querySelector('#overviewViewport .familyBranchContinuations'),'Lineage continuation is visible and compact');
const roleCard=nd.querySelector('#overviewViewport .familyPerson[data-open="uncle"]');
assert(roleCard && roleCard.textContent.includes('Brother of'),'Uncle role visible without opening a modal');
roleCard.click();
assert(nd.querySelector('#modalWrap').classList.contains('open'),'Overview cards are interactive');nd.querySelector('#closeModal').click();
nd.querySelector('#modeChart').click();
assert(nd.querySelector('#tree').classList.contains('chart-mode'),'Chart button enters connected graphic view');
nd.querySelector('#modeOverview').click();
assert(nd.querySelector('#tree').classList.contains('overview-mode'),'Family button restores clean layout');
 const a=box('Deavinder Sharma'),b=box('Rajni Sharma'),u=box('Satish Sharma'),c=box('Rajesh Gupta'),e=box('Savita Gupta'),selfBox=box('Alankar Sharma'),wifeBox=box('Payal Gupta');
 assert.equal(a.y,b.y,'First couple must share one mobile row');
 assert.equal(c.y,e.y,'Second couple must share one mobile row');
 assert(u.y>a.y,'Paternal uncle can occupy a second row within the Sharma family');
 assert(c.y>u.y,'Satish Sharma must appear BEFORE the Gupta in-laws, regardless of insertion order');
 assert(selfBox.y>c.y,'Next generation starts below both parent couples');
 assert.equal(selfBox.y,wifeBox.y,'Spouses remain together');
 assert.equal(Math.abs(a.x-b.x),170,'Mobile couple spacing uses two readable columns');
 const mobileTreeWidth=parseFloat(nd.querySelector('#treeWorld').style.width);
 assert(mobileTreeWidth<=400,'Mobile two-column layout fits on iPhone screen without 4-way compression');
 assert(nd.querySelector('#treeWorld svg path'),'Family connections are drawn');
 const paternal=nd.querySelector('.familyBranch.family-origin');
 const inlaws=nd.querySelector('.familyBranch.family-inlaws');
 const household=nd.querySelector('.familyBranch.family-household');
 assert(paternal && inlaws && household,'Three distinct family groups must be visible');
 assert(paternal.textContent.includes('Sharma Family'),'Paternal group must be labeled Sharma family');
 assert(inlaws.textContent.includes('Gupta Family'),'In-laws group must be labeled Gupta family');
 assert(paternal.textContent.includes('YOUR PARENTS'),'Paternal side is explained');
 assert(inlaws.textContent.includes('SPOUSE'),'In-laws side is explained');
 const py=parseFloat(paternal.style.top),ph=parseFloat(paternal.style.height),gy=parseFloat(inlaws.style.top);
 assert(u.y>=py&&u.y<py+ph,'Satish must be inside Deavinder’s family group');
 assert(gy>u.y,'In-law panel must start after Satish, not before');
 assert(box('Satish Sharma').el.textContent.includes('Soul departed'),'Uncle life status preserved');
 assert(box('Satish Sharma').el.textContent.includes('Brother of Deavinder'),'Satish card must explicitly identify his relationship to Deavinder');
 assert.equal(nd.querySelectorAll('.generationLabel').length,2,'Three family groups must remain two generations');

 assert(nd.querySelector('#appChrome #menuToggle'),'The menu remains in a distinct top chrome bar');
 nd.querySelector('#skipSplash').click();
 console.log('✓ iPhone 390px: paternal uncle grouped with Deavinder & Rajni before Gupta in-laws; distinct branch labels');
}finally{narrowDom.window.close()}
