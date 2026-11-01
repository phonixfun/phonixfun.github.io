// Production-mode fixture, separate origin. Generates synthetic audio; never requests a microphone.
import React, { useCallback, useState } from "react";
import { createRoot } from "react-dom/client";
import { addEffect, addAfterEffect, RootState } from "@react-three/fiber";
import { InstancedMesh } from "three";
import { Game } from "../../src/components/Game";
import { UI } from "../../src/components/UI";
import { GraphicsContext } from "../../src/contexts/GraphicsContext";
import { LangContextProvider } from "../../src/contexts/LangContext";
import { state, useStore } from "../../src/utils/useStore";
import { controller, useSession } from "../../src/session/client";
import { repository } from "../../src/storage/repository";
import { createSession, newId, SessionBundle } from "../../src/session/model";
import { parseVocabulary } from "../../src/session/vocabulary";
import { browserMedia, RecordingService } from "../../src/recording/service";
import { assessmentFixture, testWav } from "../fixtures/assessment";
import { createPlayerReport } from "../../src/assessment/report";
import { reportCsv } from "../../src/export/csv";
import { receiverUrl, renderQr } from "../../src/export/qr";
import "../../src/styles/globals.css";

declare const __BENCH_LABEL__: string, __BENCH_REVISION__: string;
const status = document.querySelector<HTMLElement>("#status")!, output = document.querySelector<HTMLElement>("#output")!;
const button = document.querySelector<HTMLButtonElement>("#run")!;
let rootState: RootState, ready = false, failed = false, cleanup = () => {};
let samples: Array<{ at: number; cpuMs: number; renderMs: number; calls: number; triangles: number }> = [];
let measuring = false, started = 0, renderMs = 0, rendered = false;
function observe(root: RootState) {
    cleanup(); rootState = root; const gl = root.gl, original = gl.render.bind(gl);
    gl.info.autoReset = false;
    gl.render = (scene, camera) => { const at = performance.now(); original(scene, camera); renderMs += performance.now() - at; rendered = true; };
    const before = addEffect(() => { started = performance.now(); renderMs = 0; rendered = false; gl.info.reset(); });
    const after = addAfterEffect(() => {
        if (measuring && rendered) samples.push({at:performance.now(),cpuMs:performance.now()-started,renderMs,calls:gl.info.render.calls,triangles:gl.info.render.triangles});
    });
    cleanup = () => { before(); after(); gl.render = original; };
}
function Host() {
    const { scene } = useStore(), view = useSession();
    const [loaded, setLoaded] = useState(false);
    const done = useCallback(() => { ready = true; setLoaded(true); }, []);
    const required = scene === "Game" && view.session?.board.phase.kind !== "finished";
    return <LangContextProvider><GraphicsContext.Provider value={{ready:loaded,required,noticeHeight:0}}>
        {(required || ["MainMenu","ChooseTheme","Credits"].includes(scene)) &&
            <Game onCreated={observe} onReady={done} onError={() => { failed=true; }} onEnvironmentError={() => { status.textContent="Environment fallback in use"; }} />}
        <UI />
    </GraphicsContext.Provider></LangContextProvider>;
}
createRoot(document.querySelector("#root")!).render(<Host />);
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve,ms));
async function until(predicate: () => boolean, timeout=20000) {
    const end = performance.now()+timeout;
    while(!predicate()) { if(failed || performance.now()>end) throw Error("Timed out: "+status.textContent); await sleep(20); }
}
const percentile = (values: number[], p: number) => values.length ? [...values].sort((a,b)=>a-b)[Math.min(values.length-1,Math.floor(values.length*p))] : null;
function resources() {
    return rootState ? { ...rootState.gl.info.memory, programs:rootState.gl.info.programs?.length, dpr:rootState.gl.getPixelRatio(), frameloop:rootState.frameloop } : null;
}
const results: any = { label:__BENCH_LABEL__, revision:__BENCH_REVISION__, build:"production webpack fixture; working tree", userAgent:navigator.userAgent,
    viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio}, scope:"Desktop browser, not physical mobile. CPU submission times are not GPU timings.", scenarios:[], checks:{} };
function flush() { output.textContent = JSON.stringify(results,null,2); }
async function measure(name: string, action: () => Promise<unknown>) {
    status.textContent = name; samples=[]; measuring=true; const start=performance.now();
    try { await action(); } finally {
        measuring=false; const elapsedMs=performance.now()-start;
        const intervals=samples.slice(1).map((sample,i)=>sample.at-samples[i].at);
        results.scenarios.push({name,elapsedMs,frames:samples.length,framesPerSecond:samples.length*1000/elapsedMs,
            cpuP50Ms:percentile(samples.map(s=>s.cpuMs),.5),cpuP95Ms:percentile(samples.map(s=>s.cpuMs),.95),
            renderP95Ms:percentile(samples.map(s=>s.renderMs),.95),intervalP95Ms:percentile(intervals,.95),
            callsP50:percentile(samples.map(s=>s.calls),.5),trianglesP50:percentile(samples.map(s=>s.triangles),.5),resources:resources()});
        flush();
    }
}
let catalog: ReturnType<typeof parseVocabulary>;
async function setup(edit?: (bundle:SessionBundle)=>void) {
    controller.leave();
    const bundle=createSession(catalog,"1",[{name:"Performance A",schoolName:"Synthetic",gradeLevel:"4"},{name:"Performance B",schoolName:"Synthetic",gradeLevel:"4"}]);
    edit?.(bundle); await repository.createSession(bundle);
    state.sessionId=bundle.session.id; state.scene="Game"; await controller.open(bundle.session.id);
    await until(()=>ready); await sleep(200); return bundle;
}
async function savePrompt() {
    const prompt=controller.getSnapshot().prompt!;
    await repository.saveRecording({id:newId(),promptId:prompt.id,startedAt:"2026-11-01T10:00:00Z",endedAt:"2026-11-01T10:00:03Z",actualDurationMs:3000,status:"complete"},testWav());
    await controller.recordingSaved(prompt.sessionId);
}
function matrices() {
    let values:number[]=[];
    rootState.scene.traverse(object=>{if(object instanceof InstancedMesh) values=Array.from(object.instanceMatrix.array);});return values;
}
document.querySelector<HTMLButtonElement>("#board")!.onclick=async()=>{
    catalog ??=parseVocabulary(await(await fetch("/data/words.json")).json());await setup();status.textContent="Comparison board (synthetic)";
};
button.onclick=async()=>{
    button.disabled=true;results.scenarios=[];results.checks={};failed=false;
    try {
        await until(()=>ready); await sleep(1200);
        catalog=parseVocabulary(await(await fetch("/data/words.json")).json());
        state.scene="MainMenu"; await sleep(300);
        results.renderer={vendor:rootState.gl.getContext().getParameter(rootState.gl.getContext().VENDOR),renderer:rootState.gl.getContext().getParameter(rootState.gl.getContext().RENDERER)};
        await measure("idle-menu-5s",()=>sleep(5000));
        await setup(); await sleep(500);
        await measure("idle-board-5s",()=>sleep(5000));
        await controller.select(0,0); await sleep(200);
        await measure("selected-board-2s",()=>sleep(2000));
        await controller.select(0,0);
        await measure("recording-panel-idle-2s",()=>sleep(2000));
        const audioContext=new AudioContext();await audioContext.resume();
        const destination=audioContext.createMediaStreamDestination(),oscillator=audioContext.createOscillator();oscillator.connect(destination);oscillator.start();
        let complete=false; const phases:Record<string,number>={};
        const recorder=new RecordingService(repository,async id=>{await controller.recordingSaved(id);complete=true;},{...browserMedia,getStream:async()=>destination.stream});
        const unsubscribe=recorder.subscribe(()=>{const s=recorder.getSnapshot();phases[s.phase]??=performance.now();});
        const prompt=controller.getSnapshot().prompt!;
        try {
            await recorder.prepare();
            await measure("record-3s-with-board",async()=>{recorder.start(prompt);await until(()=>complete);});
            const attempts=await repository.listRecordings(prompt.sessionId,prompt.playerId,prompt.itemId);
            const blob=await repository.getRecordingBlob(attempts[0].id);
            const decoded=await audioContext.decodeAudioData(await blob!.arrayBuffer());
            results.checks.recording={actualMs:attempts[0].actualDurationMs,decodedSeconds:decoded.duration,bytes:blob!.size,phases};
        } finally {unsubscribe();recorder.dispose();oscillator.stop();await audioContext.close();}
        await measure("seven-shell-pickup-and-sow",()=>until(()=>controller.getSnapshot().session?.board.phase.kind!=="animating"));
        controller.pause(); await sleep(200);
        await measure("paused-board-2s",()=>sleep(2000));
        await setup(bundle=>{
            const board=bundle.session.board,ids=board.pits.flat(2);
            board.pits=[Array.from({length:7},()=>[]),Array.from({length:7},()=>[])];
            board.pits[0][0]=ids.splice(0,1);board.pits[0][1]=ids.splice(0,7);board.pits[1][0]=ids.splice(0,42);board.pits[1][1]=ids;
            board.sequence=1;board.phase={kind:"awaiting-recording",operationId:"board-1",next:{kind:"capture",from:{seat:1,pit:0}}};
        });
        await measure("capture-42-with-pause-resume",async()=>{
            await savePrompt();await sleep(140);controller.pause();await sleep(100);const before=matrices();
            await sleep(300);results.checks.pauseMatricesUnchanged=JSON.stringify(before)===JSON.stringify(matrices());controller.resume();
            await until(()=>controller.getSnapshot().session?.board.phase.kind!=="animating");
        });
        results.checks.captureStoreCount=controller.getSnapshot().session!.board.stores[0].length;
        await measure("endgame-sweep",async()=>{
            await setup(bundle=>{const b=bundle.session.board,ids=b.pits.flat(2);b.pits=[Array.from({length:7},()=>[]),Array.from({length:7},()=>[])];b.pits[1][0]=ids.splice(0,49);b.pits[1][1]=ids;});
            await until(()=>controller.getSnapshot().session?.board.phase.kind==="finished");
        });
        const cycleResources=[];
        for(let i=0;i<3;i++){controller.leave();state.scene="Tutorial";await sleep(250);await setup();await sleep(500);cycleResources.push(resources());}
        results.checks.replayResources=cycleResources;
        controller.leave();state.scene="Tutorial";await sleep(300);
        await measure("teacher-fixture-and-exports",async()=>{
            let snapshot;
            for(let i=0;i<3;i++) snapshot=await assessmentFixture(repository,catalog.themes["1"],newId);
            const player=snapshot!.participants[0];
            for(const item of snapshot!.session.vocabulary)await repository.saveScore(snapshot!.session.id,player.id,item.id,2);
            await repository.finishAssessment(snapshot!.session.id,player.id);
            snapshot=await repository.getAssessmentSnapshot(snapshot!.session.id);
            const report=createPlayerReport(snapshot,player.id);
            const csvStart=performance.now(),csv=reportCsv(report),csvMs=performance.now()-csvStart;
            const qrStart=performance.now(),qr=await renderQr(receiverUrl(location.origin,report)),qrMs=performance.now()-qrStart;
            state.sessionId=snapshot.session.id;state.scene="Review";await sleep(700);
            const blob=await repository.getRecordingBlob(snapshot.attempts[0].id),audio=new Audio();audio.muted=true;audio.src=URL.createObjectURL(blob!);
            try{await audio.play();audio.pause();results.checks.teacherPlayback=true;}finally{URL.revokeObjectURL(audio.src);}
            results.checks.exports={csvMs,csvBytes:new Blob([csv]).size,qrMs,qrVersion:qr.version,savedSessions:(await repository.listSessions()).length};
        });
        await measure("teacher-review-idle-2s",()=>sleep(2000));
        results.checks.reviewHasCanvas=!!document.querySelector("canvas");flush();status.textContent="PASS: measurements complete";
    } catch(error) { results.error=String(error);flush();status.textContent="FAIL: "+String(error); }
    finally{measuring=false;button.disabled=false;}
};
