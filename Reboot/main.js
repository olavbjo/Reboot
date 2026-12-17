const menuToggle = document.querySelector(".menu-toggle");
const primaryMenu = document.querySelector("#primary-menu");
const requestTabs = [...document.querySelectorAll("[data-form-tab]")];
const requestLinks = [...document.querySelectorAll("[data-form]")];
const authDialog = document.querySelector("#auth-dialog");
const logoutDialog = document.querySelector("#logout-dialog");
const successDialog = document.querySelector("#success-dialog");
const authNotice = document.querySelector("#auth-notice");
const logoutNotice = document.querySelector("#logout-notice");
const cancelLogout = document.querySelector("#cancel-logout");
const confirmLogout = document.querySelector("#confirm-logout");
const loginForm = document.querySelector("#login-form");
const registerForm = document.querySelector("#register-form");
const resetForm = document.querySelector("#reset-form");
const authTabsContainer = document.querySelector("#auth-tabs");
const navAuth = document.querySelector("#nav-auth");
const authSessionState = document.querySelector("#auth-session-state");
const marketplaceContactDialog = document.querySelector("#marketplace-contact-dialog");
const heroListingImage = document.querySelector("#hero-listing-image");
const heroCarouselIndexLabel = document.querySelector("#hero-carousel-index");
const heroCarouselToggle = document.querySelector("#hero-carousel-toggle");
const supabaseConfig = window.REBOOT_SUPABASE_CONFIG;
const supabaseSdk = window.supabase;
const supabaseClient =
  supabaseSdk &&
  typeof supabaseSdk.createClient === "function" &&
  supabaseConfig &&
  typeof supabaseConfig.url === "string" &&
  typeof supabaseConfig.publishableKey === "string"
    ? supabaseSdk.createClient(supabaseConfig.url, supabaseConfig.publishableKey, {
        auth: {
          autoRefreshToken: true,
          detectSessionInUrl: true,
          persistSession: true,
        },
      })
    : null;
const imageFiles = new Map([
  ["purchase", []],
  ["sale", []],
]);
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const allowedImageExtensions = new Set(["jpg", "jpeg", "png", "webp"]);
const maxImageSize = 5 * 1024 * 1024;
const submissionNoticeStoragePrefix = "reboot:submission-notice:";
let submissionNoticeTimeout = null;
let submissionNoticeStorageKey = null;
let currentSession = null;
let heroCarouselSlides = [];
let heroCarouselIndex = 0;
let heroCarouselTimer = null;
let activeRequestType = "purchase";

menuToggle.addEventListener("click", () => {
  const isExpanded = menuToggle.getAttribute("aria-expanded") === "true";
  menuToggle.setAttribute("aria-expanded", String(!isExpanded));
  menuToggle.setAttribute("aria-label", isExpanded ? "Åpne meny" : "Lukk meny");
  primaryMenu.classList.toggle("is-open", !isExpanded);
});

primaryMenu.addEventListener("click", (event) => {
  if (event.target.closest("a")) {
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "Åpne meny");
    primaryMenu.classList.remove("is-open");
  }
});

function setActiveRequest(type, focusTab) {
  activeRequestType = type;
  for (const tab of requestTabs) {
    const isActive = tab.dataset.formTab === type;
    tab.classList.toggle("is-active", isActive);
    tab.setAttribute("aria-selected", String(isActive));
    tab.tabIndex = isActive ? 0 : -1;
    document.querySelector(`#${type}-panel`).hidden = false;
    if (!isActive) {
      document.querySelector(`#${tab.dataset.formTab}-panel`).hidden = true;
    }
    if (isActive && focusTab) tab.focus();
  }
}

for (const tab of requestTabs) {
  tab.addEventListener("click", () => setActiveRequest(tab.dataset.formTab, false));
  tab.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const nextType = tab.dataset.formTab === "purchase" ? "sale" : "purchase";
    setActiveRequest(nextType, true);
  });
}

for (const link of requestLinks) {
  link.addEventListener("click", (e) => {
    e.preventDefault();
    setActiveRequest(link.dataset.form, false);
    document.querySelector("#foresporsel").scrollIntoView({ behavior: "smooth" });
  });
}

function setFormStatus(type, message, kind = "notice") {
  const status = document.querySelector(`[data-form-status="${type}"]`);
  status.textContent = message;
  status.dataset.kind = message ? kind : "";
}

function setMinimumDeliveryDate(input) {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  input.min = [
    tomorrow.getFullYear(),
    String(tomorrow.getMonth() + 1).padStart(2, "0"),
    String(tomorrow.getDate()).padStart(2, "0"),
  ].join("-");
}

function validateDeliveryDate(form) {
  const input = form.elements.namedItem("neededBy");
  if (!input) return true;

  setMinimumDeliveryDate(input);
  if (!input.validity.rangeUnderflow) return true;

  setFormStatus(form.dataset.draft, "Leveringsdatoen må være en framtidig dato.", "validation");
  input.focus();
  input.reportValidity();
  return false;
}

for (const input of document.querySelectorAll('input[name="neededBy"]')) {
  setMinimumDeliveryDate(input);
}

function validateRequestForm(form) {
  if (!validateDeliveryDate(form)) return false;

  const invalidFields = [...form.querySelectorAll("input:invalid, select:invalid, textarea:invalid")];
  if (invalidFields.length === 0) return true;

  const messages = [];
  const missingFields = invalidFields.filter((field) => field.validity.valueMissing);
  if (missingFields.length) {
    const labels = missingFields.map((field) => {
      const label = field.labels && field.labels[0];
      if (!label) return field.name;
      return [...label.childNodes]
        .filter((node) => node.nodeType === 3)
        .map((node) => node.textContent)
        .join("")
        .replace(/\s*\*/g, "")
        .trim();
    });
    messages.push(`Fyll ut: ${labels.join(", ")}.`);
  }
  if (invalidFields.some((field) => field.validity.typeMismatch)) {
    messages.push("Kontroller at e-postadressen er gyldig.");
  }
  if (invalidFields.some((field) => field.validity.rangeUnderflow)) {
    messages.push("Mengden må være større enn 0.");
  }

  setFormStatus(form.dataset.draft, messages.join(" "), "validation");
  invalidFields[0].focus();
  invalidFields[0].reportValidity();
  return false;
}

function getSubmissionNoticeExpiry(form) {
  const fieldName = form.dataset.draft === "purchase" ? "neededBy" : "pickupDeadline";
  const dateField = form.elements.namedItem(fieldName);
  if (!dateField || !dateField.value) return Date.now() + 8000;

  const [year, month, day] = dateField.value.split("-").map(Number);
  const deadlineExpiry = new Date(year, month - 1, day + 1).getTime();
  return deadlineExpiry > Date.now() ? deadlineExpiry : Date.now() + 8000;
}

function removeStoredSubmissionNotice(storageKey) {
  try {
    localStorage.removeItem(storageKey);
  } catch (error) {
    setFormStatus("purchase", `Varslet kunne ikke fjernes fra nettleseren: ${error.message}`, "error");
  }
}

function scheduleSubmissionNotice(expiry, storageKey) {
  if (submissionNoticeTimeout) clearTimeout(submissionNoticeTimeout);
  submissionNoticeStorageKey = storageKey;
  const remaining = expiry - Date.now();
  if (remaining <= 0) {
    submissionNoticeTimeout = null;
    submissionNoticeStorageKey = null;
    removeStoredSubmissionNotice(storageKey);
    return;
  }

  submissionNoticeTimeout = setTimeout(
    () => scheduleSubmissionNotice(expiry, storageKey),
    Math.min(remaining, 2147483647),
  );
}

function persistSubmissionNotice(form, userId) {
  const storageKey = `${submissionNoticeStoragePrefix}${userId}`;
  const expiry = getSubmissionNoticeExpiry(form);
  let storageWarning = "";
  try {
    localStorage.setItem(storageKey, String(expiry));
  } catch (error) {
    storageWarning = ` Varslet beholdes bare så lenge siden er åpen: ${error.message}`;
  }
  scheduleSubmissionNotice(expiry, storageKey);
  return storageWarning;
}

function restoreSubmissionNotice(session) {
  const user = session && session.user;
  const storageKey = user ? `${submissionNoticeStoragePrefix}${user.id}` : null;
  if (storageKey && storageKey === submissionNoticeStorageKey) return;

  if (submissionNoticeTimeout) clearTimeout(submissionNoticeTimeout);
  submissionNoticeTimeout = null;
  submissionNoticeStorageKey = null;

  if (!storageKey) return;
  let storedExpiry;
  try {
    storedExpiry = localStorage.getItem(storageKey);
  } catch (error) {
    setFormStatus("purchase", `Et tidligere varsel kunne ikke hentes fra nettleseren: ${error.message}`, "error");
    return;
  }
  if (!storedExpiry) return;

  const expiry = Number(storedExpiry);
  if (!Number.isSafeInteger(expiry)) {
    removeStoredSubmissionNotice(storageKey);
    return;
  }
  scheduleSubmissionNotice(expiry, storageKey);
}

function updateAuthState(session) {
  currentSession = session;
  const user = session && session.user;
  const email = user ? user.email || "" : "";
  const displayName = user
    ? user.user_metadata && (user.user_metadata.full_name || user.user_metadata.name)
      ? user.user_metadata.full_name || user.user_metadata.name
      : email
    : "";

  navAuth.textContent = user ? "Logg ut" : "Logg inn";
  navAuth.setAttribute("aria-label", user ? `Logg ut ${email}` : "Logg inn");
  authSessionState.textContent = user
    ? `Innlogget som ${displayName}.`
    : "Du må logge inn før du kan sende inn en forespørsel.";

  for (const type of ["purchase", "sale"]) {
    const form = document.querySelector(`#${type}-form`);
    const reminder = document.querySelector(`[data-auth-reminder="${type}"]`);
    const submitButton = form.querySelector('button[type="submit"]');
    reminder.textContent = user
      ? "Du er innlogget. Fyll ut skjemaet for å sende forespørselen."
      : "Du må logge inn før forespørselen kan sendes inn.";
    submitButton.textContent = user ? "Send inn forespørsel" : "Fortsett til innlogging →";
  }
  restoreSubmissionNotice(session);
}

function saveDraft(form) {
  const values = {};
  for (const field of form.elements) {
    if (!field.name || field.type === "file" || field.type === "submit") continue;
    values[field.name] = field.type === "checkbox" ? field.checked : field.value;
  }
  try {
    sessionStorage.setItem(`reboot:draft:${form.dataset.draft}`, JSON.stringify(values));
    return true;
  } catch (error) {
    setFormStatus(form.dataset.draft, "Kunne ikke lagre kladden i denne nettleseren. Opplysningene er fortsatt synlige i skjemaet.");
    return false;
  }
}

function restoreDraft(form) {
  let rawDraft;
  try {
    rawDraft = sessionStorage.getItem(`reboot:draft:${form.dataset.draft}`);
  } catch (error) {
    setFormStatus(form.dataset.draft, "Nettleseren tillater ikke lagring av kladden. Skjemaet kan fortsatt fylles ut.");
    return;
  }
  if (!rawDraft) return;

  try {
    const values = JSON.parse(rawDraft);
    if (!values || typeof values !== "object" || Array.isArray(values)) {
      throw new Error("Ugyldig skjemakladd.");
    }
    for (const [name, value] of Object.entries(values)) {
      const field = form.elements.namedItem(name);
      if (!field || field.type === "file") continue;
      if (field.type === "checkbox" && typeof value === "boolean") field.checked = value;
      else if (typeof value === "string") field.value = value;
    }
  } catch (error) {
    setFormStatus(form.dataset.draft, "Den lagrede kladden kunne ikke leses. De utfylte feltene er ikke overskrevet.");
  }
}

for (const form of document.querySelectorAll("[data-draft]")) {
  restoreDraft(form);
  const clearResolvedValidation = () => {
    saveDraft(form);
    const status = document.querySelector(`[data-form-status="${form.dataset.draft}"]`);
    if (status.dataset.kind === "validation" && !form.querySelector(":invalid")) {
      setFormStatus(form.dataset.draft, "");
    }
  };
  form.addEventListener("input", clearResolvedValidation);
  form.addEventListener("change", clearResolvedValidation);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    saveDraft(form);
    if (!validateDeliveryDate(form)) return;

    if (!currentSession) {
      const requestEmail = form.elements.namedItem("email").value;
      loginForm.elements.namedItem("email").value = requestEmail;
      setAuthMode("login", false);
      authNotice.textContent = "Logg inn for å fortsette. Skjemautkastet ditt blir bevart.";
      authDialog.showModal();
      loginForm.elements.namedItem("email").focus();
      return;
    }

    if (!validateRequestForm(form)) return;
    setFormStatus(form.dataset.draft, "");
    void submitRequest(form);
  });
}

function renderImagePreviews(type) {
  const container = document.querySelector(`[data-image-list="${type}"]`);
  container.replaceChildren();
  for (const file of imageFiles.get(type)) {
    const preview = document.createElement("div");
    preview.className = "image-preview";
    const image = document.createElement("img");
    image.src = file.url;
    image.alt = `Forhåndsvisning av ${file.file.name}`;
    const fileName = document.createElement("span");
    fileName.textContent = file.file.name;
    const removeButton = document.createElement("button");
    removeButton.className = "image-remove";
    removeButton.type = "button";
    removeButton.setAttribute("aria-label", `Fjern ${file.file.name}`);
    removeButton.textContent = "×";
    removeButton.addEventListener("click", () => {
      URL.revokeObjectURL(file.url);
      imageFiles.set(type, imageFiles.get(type).filter((item) => item !== file));
      renderImagePreviews(type);
    });
    preview.append(image, fileName, removeButton);
    container.append(preview);
  }
}

for (const input of document.querySelectorAll("[data-image-input]")) {
  input.addEventListener("change", () => {
    const type = input.dataset.imageInput;
    const selectedFiles = [...input.files];
    const existingFiles = imageFiles.get(type);
    const maxFiles = type === "purchase" ? 1 : 5;

    if (existingFiles.length + selectedFiles.length > maxFiles) {
      setFormStatus(type, `Du kan legge ved ${maxFiles === 1 ? "ett bilde" : `opptil ${maxFiles} bilder`}.`);
      input.value = "";
      return;
    }
    const invalidFile = selectedFiles.find((file) => {
      const extension = file.name.split(".").pop().toLowerCase();
      const validType = allowedImageTypes.has(file.type) || (!file.type && allowedImageExtensions.has(extension));
      return !validType || file.size > maxImageSize;
    });
    if (invalidFile) {
      const extension = invalidFile.name.split(".").pop().toLowerCase();
      const validType = allowedImageTypes.has(invalidFile.type) || (!invalidFile.type && allowedImageExtensions.has(extension));
      setFormStatus(type, validType ? `${invalidFile.name} er større enn 5 MB.` : "Bruk JPG-, PNG- eller WebP-bilder.");
      input.value = "";
      return;
    }

    setFormStatus(type, "");
    imageFiles.set(type, [
      ...existingFiles,
      ...selectedFiles.map((file) => ({ file, url: URL.createObjectURL(file) })),
    ]);
    renderImagePreviews(type);
    input.value = "";
  });
}

function getOptionalValue(form, name) {
  const value = form.elements.namedItem(name).value.trim();
  return value || null;
}

function requestRecord(form, userId, imagePaths) {
  const value = (name) => form.elements.namedItem(name).value.trim();
  const optional = (name) => getOptionalValue(form, name);

  if (form.dataset.draft === "purchase") {
    return {
      user_id: userId,
      contact_name: value("name"),
      contact_email: value("email"),
      phone: optional("phone"),
      organization: optional("organization"),
      material: value("material"),
      description: optional("description"),
      quantity: Number(value("quantity")),
      unit: value("unit"),
      quality: optional("condition"),
      location: value("location"),
      budget: optional("budget"),
      price_flexible: form.elements.namedItem("priceFlexible").checked,
      needed_by: optional("neededBy"),
      date_flexible: form.elements.namedItem("dateFlexible").checked,
      reference_image_path: imagePaths[0] || null,
    };
  }

  return {
    user_id: userId,
    contact_name: value("name"),
    contact_email: value("email"),
    phone: optional("phone"),
    organization: optional("organization"),
    material_type: value("materialType"),
    product_name: value("productName"),
    description: optional("description"),
    quantity: Number(value("quantity")),
    unit: value("unit"),
    dimensions: optional("dimensions"),
    quality: value("condition"),
    location: value("location"),
    desired_price: optional("price"),
    price_negotiable: form.elements.namedItem("priceNegotiable").checked,
    available_from: optional("availableFrom"),
    pickup_deadline: optional("pickupDeadline"),
    image_paths: imagePaths,
  };
}

async function removeUploadedImages(paths) {
  if (paths.length === 0) return null;
  const { error } = await supabaseClient.storage.from("request-images").remove(paths);
  return error;
}

async function submitRequest(form) {
  const type = form.dataset.draft;
  const table = type === "purchase" ? "purchase_requests" : "sale_requests";
  const submitButton = form.querySelector('button[type="submit"]');
  const uploadedPaths = [];
  let insertStarted = false;
  submitButton.disabled = true;
  submitButton.textContent = "Sender forespørsel …";
  setFormStatus(type, "");

  try {
    const { data: sessionData, error: sessionError } = await supabaseClient.auth.getSession();
    if (sessionError) {
      setFormStatus(type, `Kunne ikke bekrefte innlogging: ${authErrorMessage(sessionError)}`, "error");
      return;
    }
    if (!sessionData.session) {
      updateAuthState(null);
      loginForm.elements.namedItem("email").value = form.elements.namedItem("email").value;
      setAuthMode("login", false);
      authDialog.showModal();
      loginForm.elements.namedItem("email").focus();
      return;
    }

    const userId = sessionData.session.user.id;
    for (const selected of imageFiles.get(type)) {
      const extension = selected.file.name.split(".").pop().toLowerCase();
      const path = `${userId}/${crypto.randomUUID()}.${extension}`;
      const contentType = selected.file.type || `image/${extension === "jpg" ? "jpeg" : extension}`;
      const { error } = await supabaseClient.storage
        .from("request-images")
        .upload(path, selected.file, { contentType, upsert: false });
      if (error) throw new Error(`Bildet ${selected.file.name} kunne ikke lastes opp: ${error.message}`);
      uploadedPaths.push(path);
    }

    insertStarted = true;
    const { data, error } = await supabaseClient
      .from(table)
      .insert(requestRecord(form, userId, uploadedPaths))
      .select("id")
      .single();
    if (error) {
      let cleanupMessage = "";
      try {
        const cleanupError = await removeUploadedImages(uploadedPaths);
        if (cleanupError) cleanupMessage = ` Opplastede bilder kunne ikke ryddes opp: ${cleanupError.message}`;
      } catch (cleanupError) {
        cleanupMessage = ` Opprydding av bilder feilet: ${requestErrorMessage(cleanupError)}`;
      }
      setFormStatus(type, `Forespørselen ble ikke sendt: ${error.message}.${cleanupMessage}`, "error");
      return;
    }

    const noticeWarning = persistSubmissionNotice(form, userId);
    form.reset();
    for (const selected of imageFiles.get(type)) URL.revokeObjectURL(selected.url);
    imageFiles.set(type, []);
    document.querySelector(`[data-image-list="${type}"]`).replaceChildren();
    document.querySelector(`[data-image-input="${type}"]`).value = "";

    let draftWarning = "";
    try {
      sessionStorage.removeItem(`reboot:draft:${type}`);
    } catch (error) {
      draftWarning = " Kladden kunne ikke slettes fra denne nettleseren.";
    }
    setFormStatus(type, `Forespørselen er sendt. Referanse: ${data.id}.${draftWarning}${noticeWarning}`, "success");
    successDialog.showModal();
  } catch (error) {
    let cleanupMessage = "";
    if (!insertStarted && uploadedPaths.length) {
      try {
        const cleanupError = await removeUploadedImages(uploadedPaths);
        if (cleanupError) cleanupMessage = ` Opplastede bilder kunne ikke ryddes opp: ${cleanupError.message}`;
      } catch (cleanupError) {
        cleanupMessage = ` Opprydding av bilder feilet: ${requestErrorMessage(cleanupError)}`;
      }
    }
    const uncertaintyMessage = insertStarted
      ? " Svaret fra databasen uteble, så forespørselen kan være lagret. Kontroller i Supabase før du prøver på nytt."
      : "";
    setFormStatus(type, `Forespørselen kunne ikke bekreftes: ${requestErrorMessage(error)}.${uncertaintyMessage}${cleanupMessage}`, "error");
  } finally {
    submitButton.disabled = false;
    updateAuthState(currentSession);
  }
}

const authTabs = [...document.querySelectorAll("[data-auth-tab]")];
function setAuthMode(mode, focusTab) {
  const isLogin = mode === "login";
  const isRegister = mode === "register";
  const isReset = mode === "reset";
  document.querySelector("#auth-title").textContent = isLogin
    ? "Logg inn på Reboot"
    : isReset
      ? "Velg nytt passord"
      : "Opprett en konto";
  authTabsContainer.hidden = isReset;
  document.querySelector("#login-panel").hidden = !isLogin;
  document.querySelector("#register-panel").hidden = !isRegister;
  document.querySelector("#reset-panel").hidden = !isReset;
  for (const tab of authTabs) {
    const isActive = !isReset && tab.dataset.authTab === mode;
    tab.classList.toggle("is-active", isActive);
    tab.setAttribute("aria-selected", String(isActive));
    tab.tabIndex = isActive ? 0 : -1;
    if (isActive && focusTab) tab.focus();
  }
  if (isRegister) {
    registerForm.elements.namedItem("email").value = loginForm.elements.namedItem("email").value;
  }
  authNotice.textContent = isReset
    ? "Velg et nytt passord for kontoen din."
    : supabaseClient
    ? "Kontoen din autentiseres sikkert via Supabase."
    : "Supabase-klienten er ikke tilgjengelig. Kontroller nettforbindelsen og konfigurasjonen.";
}

for (const tab of authTabs) {
  tab.addEventListener("click", () => setAuthMode(tab.dataset.authTab, false));
  tab.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    setAuthMode(tab.dataset.authTab === "login" ? "register" : "login", true);
  });
}

function authErrorMessage(error) {
  const message = error && typeof error.message === "string" ? error.message : "";
  if (/invalid login credentials/i.test(message)) return "E-posten eller passordet stemmer ikke.";
  if (/email not confirmed/i.test(message)) return "Bekreft e-postadressen din før du logger inn.";
  if (/user already registered/i.test(message)) return "Det finnes allerede en konto med denne e-postadressen. Prøv å logge inn.";
  return message || "En uventet autentiseringsfeil oppstod. Prøv igjen.";
}

function requestErrorMessage(error) {
  const message = error && typeof error.message === "string" ? error.message : "";
  return message || "En uventet feil oppstod. Prøv igjen.";
}

function redirectUrl() {
  if (window.location.protocol !== "http:" && window.location.protocol !== "https:") return undefined;
  return `${window.location.origin}${window.location.pathname}`;
}

async function submitLogin(event) {
  event.preventDefault();
  if (!loginForm.reportValidity()) return;
  if (!supabaseClient) {
    authNotice.textContent = "Supabase-klienten kunne ikke lastes. Kontroller nettforbindelsen.";
    return;
  }

  const button = loginForm.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = "Logger inn …";
  try {
    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email: loginForm.elements.namedItem("email").value.trim(),
      password: loginForm.elements.namedItem("password").value,
    });
    if (error) {
      authNotice.textContent = authErrorMessage(error);
      return;
    }

    updateAuthState(data.session);
    authDialog.close();
    setFormStatus(activeRequestType, "Du er logget inn. Skjemautkastet er bevart. Fyll ut og send inn skjemaet når du er klar.");
  } catch (error) {
    authNotice.textContent = `Kunne ikke kontakte Supabase: ${authErrorMessage(error)}`;
  } finally {
    button.disabled = false;
    button.textContent = "Logg inn";
  }
}

async function submitRegistration(event) {
  event.preventDefault();
  if (!registerForm.reportValidity()) return;
  if (!supabaseClient) {
    authNotice.textContent = "Supabase-klienten kunne ikke lastes. Kontroller nettforbindelsen.";
    return;
  }

  const button = registerForm.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = "Oppretter konto …";
  try {
    const options = {
      data: { full_name: registerForm.elements.namedItem("name").value.trim() },
    };
    const emailRedirectTo = redirectUrl();
    if (emailRedirectTo) options.emailRedirectTo = emailRedirectTo;

    const { data, error } = await supabaseClient.auth.signUp({
      email: registerForm.elements.namedItem("email").value.trim(),
      password: registerForm.elements.namedItem("password").value,
      options,
    });
    if (error) {
      authNotice.textContent = authErrorMessage(error);
      return;
    }

    if (data.session) {
      updateAuthState(data.session);
      authDialog.close();
      setFormStatus(activeRequestType, "Kontoen er opprettet og du er logget inn. Fyll ut og send inn skjemaet når du er klar.");
      return;
    }
    authNotice.textContent = "Kontoen er opprettet. Følg instruksjonene i e-posten for å bekrefte adressen før du logger inn.";
  } catch (error) {
    authNotice.textContent = `Kunne ikke kontakte Supabase: ${authErrorMessage(error)}`;
  } finally {
    button.disabled = false;
    button.textContent = "Opprett konto";
  }
}

// Password visibility toggle
document.addEventListener("click", (event) => {
  if (event.target.closest(".password-toggle")) {
    event.preventDefault();
    const button = event.target.closest(".password-toggle");
    const input = button.closest(".password-input-wrapper").querySelector("input");
    if (input) {
      const isPassword = input.type === "password";
      input.type = isPassword ? "text" : "password";
      button.setAttribute("aria-label", isPassword ? "Skjul passord" : "Vis passord");
      button.classList.toggle("visible", isPassword);
    }
  }
});

loginForm.addEventListener("submit", submitLogin);
registerForm.addEventListener("submit", submitRegistration);

async function submitPasswordReset(event) {
  event.preventDefault();
  if (!resetForm.reportValidity()) return;
  const password = resetForm.elements.namedItem("password").value;
  const confirmation = resetForm.elements.namedItem("confirmPassword").value;
  if (password !== confirmation) {
    authNotice.textContent = "Passordene er ikke like.";
    resetForm.elements.namedItem("confirmPassword").focus();
    return;
  }
  if (!supabaseClient) {
    authNotice.textContent = "Supabase-klienten kunne ikke lastes. Kontroller nettforbindelsen.";
    return;
  }

  const button = resetForm.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = "Lagrer …";
  try {
    const { error } = await supabaseClient.auth.updateUser({ password });
    if (error) {
      authNotice.textContent = authErrorMessage(error);
      return;
    }

    authDialog.close();
    authSessionState.textContent = "Passordet er oppdatert. Du er logget inn.";
  } catch (error) {
    authNotice.textContent = `Kunne ikke kontakte Supabase: ${authErrorMessage(error)}`;
  } finally {
    button.disabled = false;
    button.textContent = "Lagre nytt passord";
  }
}

resetForm.addEventListener("submit", submitPasswordReset);

document.querySelector("#forgot-password").addEventListener("click", async () => {
  const email = loginForm.elements.namedItem("email").value.trim();
  if (!email) {
    authNotice.textContent = "Skriv inn e-postadressen din først.";
    loginForm.elements.namedItem("email").focus();
    return;
  }
  if (!supabaseClient) {
    authNotice.textContent = "Supabase-klienten kunne ikke lastes. Kontroller nettforbindelsen.";
    return;
  }

  const options = {};
  const emailRedirectTo = redirectUrl();
  if (emailRedirectTo) options.redirectTo = emailRedirectTo;
  const button = document.querySelector("#forgot-password");
  button.disabled = true;
  try {
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email, options);
    authNotice.textContent = error
      ? authErrorMessage(error)
      : "Hvis en konto finnes for denne adressen, blir en lenke for passordtilbakestilling sendt.";
  } catch (error) {
    authNotice.textContent = `Kunne ikke kontakte Supabase: ${authErrorMessage(error)}`;
  } finally {
    button.disabled = false;
  }
});

navAuth.addEventListener("click", () => {
  menuToggle.setAttribute("aria-expanded", "false");
  menuToggle.setAttribute("aria-label", "Åpne meny");
  primaryMenu.classList.remove("is-open");
  if (currentSession) {
    logoutNotice.textContent = "";
    logoutDialog.showModal();
    return;
  }
  setAuthMode("login", false);
  authDialog.showModal();
  loginForm.elements.namedItem("email").focus();
});

cancelLogout.addEventListener("click", () => logoutDialog.close());

confirmLogout.addEventListener("click", async () => {
  if (!supabaseClient) {
    logoutNotice.textContent = "Supabase-klienten kunne ikke lastes. Kontroller nettforbindelsen.";
    return;
  }

  confirmLogout.disabled = true;
  cancelLogout.disabled = true;
  try {
    const { error } = await supabaseClient.auth.signOut();
    if (error) {
      logoutNotice.textContent = `Kunne ikke logge ut: ${authErrorMessage(error)}`;
      return;
    }
    logoutDialog.close();
  } catch (error) {
    logoutNotice.textContent = `Kunne ikke logge ut: ${authErrorMessage(error)}`;
  } finally {
    confirmLogout.disabled = false;
    cancelLogout.disabled = false;
  }
});

if (supabaseClient) {
  authSessionState.textContent = "Sjekker innlogging …";
  supabaseClient.auth.onAuthStateChange((event, session) => {
    updateAuthState(session);
    if (event === "PASSWORD_RECOVERY") {
      setAuthMode("reset", false);
      if (!authDialog.open) authDialog.showModal();
    }
  });
  supabaseClient.auth.getSession()
    .then(({ data, error }) => {
      if (error) {
        authSessionState.textContent = `Kunne ikke hente innlogging: ${authErrorMessage(error)}`;
        return;
      }
      updateAuthState(data.session);
    })
    .catch((error) => {
      authSessionState.textContent = `Kunne ikke hente innlogging: ${authErrorMessage(error)}`;
    });
} else {
  updateAuthState(null);
  authSessionState.textContent = "Supabase-klienten ble ikke lastet. Kontroller nettforbindelsen.";
  authNotice.textContent = "Supabase-klienten ble ikke lastet. Kontroller nettforbindelsen og prøv igjen.";
}

authDialog.addEventListener("close", () => {
  loginForm.elements.namedItem("password").value = "";
  registerForm.elements.namedItem("password").value = "";
  resetForm.elements.namedItem("password").value = "";
  resetForm.elements.namedItem("confirmPassword").value = "";
});

document.querySelector(".dialog-close").addEventListener("click", () => authDialog.close());
authDialog.addEventListener("click", (event) => {
  if (event.target === authDialog) authDialog.close();
});

function closeSuccessDialog() {
  successDialog.close();
}

document.querySelector(".success-dialog-close").addEventListener("click", closeSuccessDialog);
document.querySelector(".success-done").addEventListener("click", closeSuccessDialog);
successDialog.addEventListener("click", (event) => {
  if (event.target === successDialog) closeSuccessDialog();
});

// Marketplace functionality
function showHeroCarouselSlide() {
  const listing = heroCarouselSlides[heroCarouselIndex];
  if (!listing || !heroListingImage) return;

  heroListingImage.classList.add("is-transitioning");
  window.setTimeout(() => {
    heroListingImage.src = listing.imageUrl;
    heroListingImage.alt = `Bilde av ${listing.material || "publiserte materialer"}`;
    heroListingImage.hidden = false;
    if (heroCarouselIndexLabel) {
      heroCarouselIndexLabel.textContent =
        `${String(heroCarouselIndex + 1).padStart(2, "0")} / ${String(heroCarouselSlides.length).padStart(2, "0")}`;
    }
    window.requestAnimationFrame(() => heroListingImage.classList.remove("is-transitioning"));
  }, 180);
}

function setHeroCarouselPlaying(playing) {
  window.clearInterval(heroCarouselTimer);
  heroCarouselTimer = null;
  if (!heroCarouselToggle) return;

  const canPlay = heroCarouselSlides.length > 1;
  heroCarouselToggle.hidden = !canPlay;
  if (!canPlay) return;

  if (playing) {
    heroCarouselToggle.textContent = "Pause";
    heroCarouselToggle.setAttribute("aria-label", "Sett bildevisningen på pause");
    heroCarouselTimer = window.setInterval(() => {
      if (document.hidden) return;
      heroCarouselIndex = (heroCarouselIndex + 1) % heroCarouselSlides.length;
      showHeroCarouselSlide();
    }, 5000);
  } else {
    heroCarouselToggle.textContent = "Start rullering";
    heroCarouselToggle.setAttribute("aria-label", "Start rullerende bildevisning");
  }
}

function initHeroCarousel(slides) {
  heroCarouselSlides = slides;
  heroCarouselIndex = 0;
  if (!slides.length) {
    if (heroListingImage) heroListingImage.hidden = true;
    setHeroCarouselPlaying(false);
    return;
  }

  showHeroCarouselSlide();
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  setHeroCarouselPlaying(!prefersReducedMotion);
}

heroCarouselToggle?.addEventListener("click", () => {
  setHeroCarouselPlaying(heroCarouselTimer === null);
});

function formatMarketplacePrice(price) {
  if (price === null || price === "") return "Pris forhandles";

  const amount = Number(price);
  if (!Number.isFinite(amount)) return price;

  return new Intl.NumberFormat("nb-NO", { style: "currency", currency: "NOK" }).format(amount);
}

async function initMarketplace() {
  const listingsContainer = document.querySelector("#marketplace-listings");
  if (!listingsContainer || !supabaseClient) return;

  try {
    // Hent aktive salgsforespørsler fra Supabase
    const { data: listings, error } = await supabaseClient
      .from('sale_requests')
      .select('id, user_id, material_type, product_name, quantity, unit, desired_price, location, description, image_paths, created_at, status')
      .eq('status', 'Mottatt')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error loading marketplace listings:', error);
      listingsContainer.innerHTML = '';
      initHeroCarousel([]);
      return;
    }

    if (!listings || listings.length === 0) {
      listingsContainer.innerHTML = '';
      initHeroCarousel([]);
      return;
    }

    // Generer signed URLs for bildene
    const listingsWithImages = await Promise.all(
      listings.map(async (listing) => {
        let imageUrl = null;

        // Generer signed URL for første bilde hvis det finnes
        if (listing.image_paths && listing.image_paths.length > 0) {
          try {
            const imagePath = listing.image_paths[0];
            const { data: signedUrl, error: urlError } = await supabaseClient.storage
              .from('request-images')
              .createSignedUrl(imagePath, 3600); // 1 time validitet

            if (!urlError && signedUrl?.signedUrl) {
              imageUrl = signedUrl.signedUrl;
            }
          } catch (err) {
            console.warn('Could not generate signed URL for listing:', listing.id, err);
          }
        }

        return {
          ...listing,
          material: listing.material_type || listing.product_name,
          price_range: formatMarketplacePrice(listing.desired_price),
          imageUrl: imageUrl || 'https://via.placeholder.com/300x200?text=Ingen+bilde',
          hasImage: Boolean(imageUrl)
        };
      })
    );

    initHeroCarousel(listingsWithImages.filter(listing => listing.hasImage));

    // Render annonser
    listingsContainer.innerHTML = listingsWithImages.map(listing => `
      <div class="marketplace-card">
        <div class="marketplace-card-image">
          <img src="${listing.imageUrl}" alt="${listing.material}" loading="lazy" />
        </div>
        <div class="marketplace-card-content">
          <div class="marketplace-card-material">${listing.material}</div>
          <div class="marketplace-card-detail"><strong>Mengde:</strong> ${listing.quantity} ${listing.unit}</div>
          <div class="marketplace-card-price">${listing.price_range}</div>
          <div class="marketplace-card-location">📍 ${listing.location}</div>
          <button class="marketplace-card-button" onclick="showMarketplaceContact()">
            Interessert
          </button>
        </div>
      </div>
    `).join('');
  } catch (err) {
    console.error('Marketplace error:', err);
    listingsContainer.innerHTML = '';
  }
}

function showMarketplaceContact() {
  marketplaceContactDialog.showModal();
}

document.querySelector(".dialog-close")?.addEventListener("click", () => {
  if (marketplaceContactDialog?.open) marketplaceContactDialog.close();
});

marketplaceContactDialog?.addEventListener("click", (event) => {
  if (event.target === marketplaceContactDialog) marketplaceContactDialog.close();
});

// Initialize marketplace on page load (wait for Supabase to be ready)
document.addEventListener("DOMContentLoaded", async () => {
  // Wait for Supabase to be initialized
  let attempts = 0;
  while (!supabaseClient && attempts < 20) {
    await new Promise(resolve => setTimeout(resolve, 100));
    attempts++;
  }
  
  if (supabaseClient) {
    initMarketplace();
  } else {
    console.warn('Supabase client not initialized');
  }
});

window.addEventListener("pagehide", () => {
  for (const files of imageFiles.values()) {
    for (const file of files) URL.revokeObjectURL(file.url);
  }
});
