// Shared between server and browser: a preset only enables the listed keys.
const preset=(modules, pt, en)=>Object.freeze({
  modules:Object.freeze(modules),pt:Object.freeze(pt),en:Object.freeze(en),
});
export const PLUGIN_PRESETS=Object.freeze({
  essential:preset(['search','presence','history','export'],
    ['Essencial','Busca, presença, histórico e backup para facilitar a sessão, sem ativar regras extras.'],
    ['Essentials','Search, presence, history and backups, without optional game rules.']),
  combat:preset(['combat','abilities','bestiary','reaction','effects'],
    ['Combate','Ataques, habilidades, bestiário, reações e retorno visual. O mestre continua confirmando as ações de combate.'],
    ['Combat','Attacks, abilities, bestiary, reactions and visual feedback. The GM still confirms combat actions.']),
  cinematic:preset(['effects','vfx','vfxstudio','crit','npctalk'],
    ['Cinemático','Efeitos, críticos em destaque, falas de NPC e Estúdio VFX. O compositor funciona sem chave.'],
    ['Cinematic','Effects, critical highlights, NPC dialogue and the VFX Studio. The composer needs no API key.']),
});
export function missingPresetModules(presetId, current){
  return Object.hasOwn(PLUGIN_PRESETS,presetId) ? PLUGIN_PRESETS[presetId].modules.filter(id=>current?.[id]!==true) : null;
}
