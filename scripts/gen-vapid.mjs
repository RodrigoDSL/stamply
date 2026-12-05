// Gera o par de chaves VAPID do Stamply e grava cada uma num arquivo FORA do projeto.
//
// Uso:  node --experimental-strip-types scripts/gen-vapid.mjs <pasta-fora-do-projeto>
//
// - Mostra só a chave PÚBLICA (vai para VITE_VAPID_PUBLIC_KEY no .env).
// - A chave privada é gravada em <pasta>/vapid-private.txt e nunca aparece no terminal.
//   Cadastre-a nos secrets do Supabase e depois apague o arquivo.
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { resolve, relative, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { generateVapidKeys } from "../supabase/functions/_shared/webpush.ts";

const project = resolve(fileURLToPath(new URL("..", import.meta.url)));
const arg = process.argv[2];
if (!arg) {
  console.error("Informe a pasta de saída, fora do projeto. Ex.: node --experimental-strip-types scripts/gen-vapid.mjs C:/Users/voce/stamply-chaves");
  process.exit(1);
}
const out = resolve(arg);
const rel = relative(project, out);
if (!rel || (!rel.startsWith("..") && !isAbsolute(rel))) {
  console.error("Por segurança, a pasta precisa ficar FORA do projeto (para a chave privada nunca ir para o git).");
  process.exit(1);
}
const privFile = join(out, "vapid-private.txt");
if (existsSync(privFile)) {
  console.error(`Já existe ${privFile}. Apague o arquivo antigo antes de gerar outro par (trocar as chaves invalida as assinaturas atuais).`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
const keys = await generateVapidKeys();
writeFileSync(join(out, "vapid-public.txt"), keys.publicKey + "\n");
writeFileSync(privFile, keys.privateKey + "\n", { mode: 0o600 });

console.log("Chave pública (pode aparecer; vai no .env):");
console.log(`  VITE_VAPID_PUBLIC_KEY=${keys.publicKey}`);
console.log("");
console.log(`Chave privada gravada em: ${privFile} (não foi mostrada).`);
console.log("Cadastre nos secrets do Supabase (no Git Bash):");
console.log(`  supabase secrets set VAPID_PUBLIC_KEY=${keys.publicKey}`);
console.log(`  supabase secrets set VAPID_PRIVATE_KEY="$(cat '${privFile.replace(/\\/g, "/")}')"`);
console.log('  supabase secrets set VAPID_SUBJECT="mailto:SEU-EMAIL-DE-CONTATO"');
console.log("Depois, apague o arquivo da chave privada.");
