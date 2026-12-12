// Runs the AI model off the main thread so the page stays responsive
importScripts('https://cdn.jsdelivr.net/npm/onnxruntime-web@1.17.1/dist/ort.min.js');
ort.env.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.17.1/dist/';
ort.env.wasm.numThreads=1;
let sess=null,queue=Promise.resolve();
async function handle({id,type,buf,data,S}){
  try{
    if(type==='load'){
      sess=await ort.InferenceSession.create(buf,{executionProviders:['wasm']});
      postMessage({id});
      return;
    }
    const out=await sess.run({[sess.inputNames[0]]:new ort.Tensor('float32',data,[1,3,S,S])});
    const m=new Float32Array(out[sess.outputNames[0]].data);
    postMessage({id,data:m},[m.buffer]);
  }catch(e){postMessage({id,error:(e&&e.message)||String(e)})}
}
onmessage=e=>{queue=queue.then(()=>handle(e.data))};
