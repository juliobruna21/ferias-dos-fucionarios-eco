const loginForm = document.querySelector("#loginForm");
const loginError = document.querySelector("#loginError");

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.textContent = "";

  const username = document.querySelector("#username").value.trim();
  const password = document.querySelector("#password").value.trim();

  try {
    const response = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });
    const result = await response.json();

    if (!response.ok) {
      loginError.textContent = result.error || "Login ou senha incorretos.";
      return;
    }

    sessionStorage.setItem("ecoToken", result.token);
    sessionStorage.setItem("ecoUser", JSON.stringify(result.user));
    window.location.href = "painel.html";
  } catch {
    loginError.textContent = "Servidor indisponivel. Aguarde alguns segundos e tente novamente.";
  }
});
