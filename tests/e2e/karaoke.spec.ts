import { expect, test } from "@playwright/test";

test("a TV abre o palco sem login e avisa quando não consegue o código", async ({ page }) => {
  await page.goto("/tv");
  await expect(page).toHaveURL(/\/tv$/);
  await expect(page.getByRole("heading", { name: "Noite de karaokê" })).toBeVisible();
  // Sem o banco (ambiente de teste), a porta continua fechada e explica.
  await page.getByRole("button", { name: "Abrir as portas" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Não consegui abrir as portas" })).toBeVisible();
});

test("o controle no celular exige login e guarda o código da TV para depois", async ({ page }) => {
  await page.goto("/karaoke?tv=ABCDEF");
  await expect(page).toHaveURL(/\/entrar\?depois=%2Fkaraoke%3Ftv%3DABCDEF/);
});

test("a busca de músicas não responde a visitante", async ({ request }) => {
  for (const rota of ["buscar", "sugestoes"]) {
    const r = await request.get(`/api/karaoke/${rota}?q=evidencias`, { maxRedirects: 0 });
    expect([307, 401]).toContain(r.status());
  }
});

test("as páginas de microfone exigem login, e só o karaokê no celular libera o microfone", async ({ page, request }) => {
  for (const pagina of ["ouvido", "microfone"]) {
    await page.goto(`/karaoke/${pagina}`);
    await expect(page).toHaveURL(new RegExp(`/entrar\\?depois=%2Fkaraoke%2F${pagina}`));
  }
  for (const caminho of ["/karaoke", "/karaoke/ouvido", "/karaoke/microfone"]) {
    const r = await request.get(caminho, { maxRedirects: 0 });
    expect(r.headers()["permissions-policy"]).toContain("microphone=(self)");
  }
  for (const caminho of ["/tv", "/entrar"]) {
    const r = await request.get(caminho);
    expect(r.headers()["permissions-policy"]).toContain("microphone=()");
  }
});
