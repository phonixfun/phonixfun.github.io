// Reproducible offline derivative. Runtime keeps the original normal/UV data.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const draco=require("draco3d"),{MeshoptSimplifier}=require("meshoptimizer");
async function main(){
    const root=path.resolve(__dirname,".."),source=fs.readFileSync(path.join(root,"public/meshes/Shell.glb"));
    const jsonLength=source.readUInt32LE(12),json=JSON.parse(source.subarray(20,20+jsonLength).toString());
    const bin=source.subarray(28+jsonLength),primitive=json.meshes[0].primitives[0],extension=primitive.extensions.KHR_draco_mesh_compression;
    const view=json.bufferViews[extension.bufferView],bytes=bin.subarray(view.byteOffset||0,(view.byteOffset||0)+view.byteLength);
    const d=await draco.createDecoderModule({}),decoder=new d.Decoder(),buffer=new d.DecoderBuffer(),mesh=new d.Mesh();
    buffer.Init(new Int8Array(bytes),bytes.length);const status=decoder.DecodeBufferToMesh(buffer,mesh);
    if(!status.ok())throw Error(status.error_msg());
    const indices=new Uint32Array(mesh.num_faces()*3),face=new d.DracoInt32Array();
    for(let i=0;i<mesh.num_faces();i++){decoder.GetFaceFromMesh(mesh,i,face);for(let j=0;j<3;j++)indices[i*3+j]=face.GetValue(j);}
    const attrs={};
    for(const [name,id] of Object.entries(extension.attributes)){
        const attribute=decoder.GetAttributeByUniqueId(mesh,id),size=attribute.num_components(),values=new d.DracoFloat32Array();
        decoder.GetAttributeFloatForAllPoints(mesh,attribute,values);
        attrs[name]={size,data:Float32Array.from({length:values.size()},(_,i)=>values.GetValue(i))};d.destroy(values);
    }
    [face,mesh,buffer,decoder].forEach(object=>d.destroy(object));
    await MeshoptSimplifier.ready;
    const [simplified,error]=MeshoptSimplifier.simplify(indices,attrs.POSITION.data,3,600*3,0.025);
    const [remap,count]=MeshoptSimplifier.compactMesh(simplified);
    const chunks=[],bufferViews=[],accessors=[],attributes={};
    let offset=0;
    function append(array,type,componentType,min,max){
        const data=Buffer.from(array.buffer,array.byteOffset,array.byteLength),bufferView=bufferViews.length;
        bufferViews.push({buffer:0,byteOffset:offset,byteLength:data.length});chunks.push(data);offset+=data.length;
        if(offset%4){const padding=Buffer.alloc(4-offset%4);chunks.push(padding);offset+=padding.length;}
        accessors.push({bufferView,componentType,count:array.length/(type==="VEC3"?3:type==="VEC2"?2:1),type,...(min?{min,max}:{})});return accessors.length-1;
    }
    for(const [name,attr] of Object.entries(attrs)){
        const data=new Float32Array(count*attr.size);
        for(let old=0;old<remap.length;old++)if(remap[old]<count)for(let j=0;j<attr.size;j++)data[remap[old]*attr.size+j]=attr.data[old*attr.size+j];
        const min=name==="POSITION"?Array.from({length:3},(_,axis)=>Math.min(...data.filter((_,i)=>i%3===axis))):undefined;
        const max=name==="POSITION"?Array.from({length:3},(_,axis)=>Math.max(...data.filter((_,i)=>i%3===axis))):undefined;
        attributes[name]=append(data,attr.size===3?"VEC3":"VEC2",5126,min,max);
        attr.data=data;
    }
    const index=append(new Uint16Array(simplified),"SCALAR",5123);
    const asset={asset:{version:"2.0",generator:"Phonix Fun simplify-shell; meshoptimizer 0.18.1",copyright:"Cowrie Shell by RISD Nature Lab, CC BY 4.0; simplified derivative"},
        scene:0,scenes:[{nodes:[0]}],nodes:[{name:"LP_Shell",mesh:0}],meshes:[{name:"Shell_mobile",primitives:[{attributes,indices:index,mode:4}]}],buffers:[{byteLength:offset}],bufferViews,accessors};
    const e=await draco.createEncoderModule({}),encoder=new e.Encoder(),builder=new e.MeshBuilder(),encodedMesh=new e.Mesh(),encoded=new e.DracoInt8Array();
    builder.AddFacesToMesh(encodedMesh,simplified.length/3,simplified);
    const ids={},semantics={POSITION:e.POSITION,NORMAL:e.NORMAL,TEXCOORD_0:e.TEX_COORD};
    for(const [name,attr] of Object.entries(attrs))ids[name]=builder.AddFloatAttributeToMesh(encodedMesh,semantics[name],count,attr.size,attr.data);
    encoder.SetSpeedOptions(5,5);encoder.SetEncodingMethod(e.MESH_EDGEBREAKER_ENCODING);
    encoder.SetAttributeQuantization(e.POSITION,14);encoder.SetAttributeQuantization(e.NORMAL,10);encoder.SetAttributeQuantization(e.TEX_COORD,12);
    const length=encoder.EncodeMeshToDracoBuffer(encodedMesh,encoded);
    if(length<=0)throw Error("Draco encoding failed");
    let binary=Buffer.from(Array.from({length},(_,i)=>encoded.GetValue(i)&255));
    binary=Buffer.concat([binary,Buffer.alloc((4-binary.length%4)%4)]);
    [encoded,encodedMesh,builder,encoder].forEach(object=>e.destroy(object));
    asset.extensionsUsed=asset.extensionsRequired=["KHR_draco_mesh_compression"];
    asset.meshes[0].primitives[0].extensions={KHR_draco_mesh_compression:{bufferView:0,attributes:ids}};
    asset.buffers=[{byteLength:binary.length}];asset.bufferViews=[{buffer:0,byteOffset:0,byteLength:length}];
    asset.accessors.forEach(accessor=>delete accessor.bufferView);
    let metadata=Buffer.from(JSON.stringify(asset));metadata=Buffer.concat([metadata,Buffer.alloc((4-metadata.length%4)%4,32)]);
    const header=Buffer.alloc(12),jh=Buffer.alloc(8),bh=Buffer.alloc(8);
    header.writeUInt32LE(0x46546c67);header.writeUInt32LE(2,4);header.writeUInt32LE(28+metadata.length+binary.length,8);
    jh.writeUInt32LE(metadata.length);jh.writeUInt32LE(0x4e4f534a,4);bh.writeUInt32LE(binary.length);bh.writeUInt32LE(0x004e4942,4);
    const result=Buffer.concat([header,jh,metadata,bh,binary]);
    const destination=path.join(root,"public/meshes/Shell.mobile.glb");
    if(process.argv.includes("--check")){if(!fs.existsSync(destination)||!fs.readFileSync(destination).equals(result))throw Error("Shell.mobile.glb is stale. Run yarn shell:build.");}
    else fs.writeFileSync(destination,result);
    const report={sourceSha256:crypto.createHash("sha256").update(source).digest("hex"),sourceTriangles:indices.length/3,triangles:simplified.length/3,vertices:count,relativeError:error,sourceBytes:source.length,bytes:result.length};
    console.log(JSON.stringify(report,null,2));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
