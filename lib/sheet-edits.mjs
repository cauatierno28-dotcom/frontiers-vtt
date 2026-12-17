// Apply only fields edited by the owner. Compare each old value independently
// so updates to other fields, including combat-side resource changes, survive.
export function mergeSheetEdits(current, seed, edit) {
  const object = x => x && typeof x === 'object' && !Array.isArray(x);
  const equal = (a,b) => {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v,i)=>equal(v,b[i]));
    if (!object(a) || !object(b)) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(key=>Object.hasOwn(b,key) && equal(a[key],b[key]));
  };
  const invalid = () => { throw Object.assign(new Error('Alteração da ficha inválida.'),{status:400}); };
  const conflict = () => { throw Object.assign(new Error('A ficha mudou em outra aba. A alteração não foi aplicada.'),{status:409}); };
  if (!object(edit) || !object(edit.fields) || !object(edit.blocks)) invalid();
  const updated = structuredClone(current || seed);
  const fields = ['nome','private','retrato'];
  const set = (target, key, pair, previous) => {
    if (!Array.isArray(pair) || pair.length !== 2) invalid();
    const [before,after] = pair;
    if (!equal(previous,before) && !equal(previous,after)) conflict();
    target[key] = after;
  };
  for (const [key,pair] of Object.entries(edit.fields)) {
    if (!fields.includes(key) || !Array.isArray(pair) ||
      (key === 'nome' && (typeof pair[1] !== 'string' || pair[1].length > 80)) ||
      (key === 'private' && typeof pair[1] !== 'boolean') ||
      (key === 'retrato' && !object(pair[1]))) invalid();
    let previous = updated[key];
    if (key === 'private') previous = previous === true;
    if (key === 'nome') previous = previous || 'Meu personagem';
    if (key === 'retrato' && !previous) previous = pair[0]?.imagem ? null : pair[0];
    set(updated,key,pair,previous);
  }
  const aliases = {bar:'barra',attribute:'atributo',counter:'contador',text:'texto',spell:'magia'};
  const legacy = Array.isArray(updated.blocks) ? updated.blocks.filter(object) : [];
  const primary = Array.isArray(updated.blocos) && updated.blocos.length ? updated.blocos.filter(object) : legacy;
  const mirror = new Map(legacy.map(b=>[b.id,b]));
  const blocks = new Map(primary.map(b => {
    const blk = {...b,tipo:b.tipo || aliases[b.type] || b.type};
    if (!b.tipo) {
      if (b.name !== undefined) blk.nome = b.name;
      if (b.maximum !== undefined) blk.max = b.maximum;
    }
    if (['barra','contador'].includes(blk.tipo) && Number.isFinite(mirror.get(b.id)?.value)) {
      const value = mirror.get(b.id).value;
      blk.valor = blk.tipo === 'barra' && Number.isFinite(blk.max) ? Math.max(0,Math.min(blk.max,value)) : value;
    }
    return [b.id,blk];
  }));
  const original = [...blocks.keys()];
  const allowed = ['titulo','texto','nome','simbolo','cor','valor','max','dado','bonus','descricao','custo','recurso','resourceBlockId','alcance','area','duracao','roll','favorito'];
  for (const [id, op] of Object.entries(edit.blocks)) {
    if (!object(op) || id.length > 80 || !id) invalid();
    if (op.add) {
      if (!object(op.add) || op.add.id !== id) invalid();
      if (blocks.has(id) && !equal(blocks.get(id),op.add)) conflict();
      blocks.set(id,op.add);
    } else if (op.remove) {
      const actual = blocks.get(id);
      if (actual && !Object.entries(op.remove).every(([key,value])=>actual[key] === undefined || equal(actual[key],value))) conflict();
      blocks.delete(id);
    } else {
      const actual = blocks.get(id);
      if (!actual) conflict();
      for (const [key,pair] of Object.entries(op.fields || {})) {
        if (!allowed.includes(key)) invalid();
        set(actual,key,pair,actual[key] === undefined ? pair[0] : actual[key]);
      }
    }
  }
  let order = [...blocks.keys()];
  if (edit.order) {
    if (!Array.isArray(edit.order) || edit.order.length !== 2 ||
      !edit.order.every(list=>Array.isArray(list) && list.every(id=>typeof id==='string'))) invalid();
    const [before,after] = edit.order;
    // Only reorder known blocks; a second tab's newly added blocks survive.
    // If another tab independently reordered the same known blocks, report it.
    const known = new Set(before.filter(id=>blocks.has(id) && after.includes(id)));
    const actual = original.filter(id=>known.has(id));
    if (!equal(actual,before.filter(id=>known.has(id))) && !equal(actual,after.filter(id=>known.has(id)))) conflict();
    const reordered = [...new Set(after.filter(id=>blocks.has(id)))];
    order = [...reordered,...order.filter(id=>!reordered.includes(id))];
  }
  updated.blocos = order.map(id=>blocks.get(id));
  updated.blocks = updated.blocos.map(b=>{
    const mirrorBlock = {...mirror.get(b.id),...b};
    if (['barra','contador'].includes(b.tipo)) mirrorBlock.value=b.valor;
    return mirrorBlock;
  });
  return updated;
}
