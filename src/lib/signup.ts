/** Confere o formulário de entrar/criar conta antes de mandar. Devolve a frase do erro ou null. Função pura. */
export type SignupForm = { mode: "login" | "signup"; store: boolean; storeName: string; name: string; email: string; password: string };

export function signupProblem(f: SignupForm): string | null {
  if (f.mode === "signup") {
    if (f.store && f.storeName.trim().length < 2) return "Escreva o nome da loja.";
    if (f.name.trim().length < 2) return "Escreva o seu nome.";
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return "Confira o e-mail, por exemplo nome@email.com.";
  if (!f.password) return "Escreva a senha.";
  if (f.mode === "signup" && f.password.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
  return null;
}
