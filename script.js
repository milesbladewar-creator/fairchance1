/* ============================================================
   FAIRCHANCE - MAIN JAVASCRIPT
   ============================================================
   Purpose:
   - Connect all FairChance pages.
   - Handle login and registration without a database.
   - Store temporary data in localStorage only.
   - Protect user/admin pages.
   - Handle search, navigation, profile editing and demo actions.

   NOTE:
   This is a frontend prototype. Replace localStorage with PHP/MySQL
   authentication when the database is ready.
   ============================================================ */

"use strict";

// ============================================================
// 1. STORAGE KEYS
// ============================================================

// Where each account type lands after signing in or registering.
// Add a new line here when another account type gets its own dashboard.
const DASHBOARD_PAGES = {
    Volunteer: "volunteerdashboard.html",
    PWD: "pwddashboard.html"
};

// Used when no account is signed in.
const DEFAULT_DASHBOARD = "volunteerdashboard.html";

const STORAGE_KEYS = {
    user: "fc_user",                // old single-account key (migrated automatically)
    userLoggedIn: "fc_logged_in",   // old login flag (no longer used)
    adminLoggedIn: "fc_admin",
    theme: "fc_theme",
    accounts: "fc_accounts",        // every registered account (shared by all tabs)
    session: "fc_session",          // which account is signed in on THIS tab
    requests: "fc_requests"         // help requests sent by PWD accounts
};

// Admin-only account (frontend prototype).
// Replace this with a real database/PHP check when the backend is ready.
const ADMIN_ACCOUNT = {
    username: "MilesAd",
    password: "admin123"
};

// ============================================================
// 2. FAIRCHANCE APP OBJECT
// ============================================================

const FC = {

    // --------------------------------------------------------
    // User Storage
    // --------------------------------------------------------

    // --------------------------------------------------------
    // Accounts (shared by every tab of this browser)
    // --------------------------------------------------------
    // No database yet: every account is kept in localStorage so a PWD
    // account and a Volunteer account can talk to each other when they
    // are open in two tabs or windows of the same browser.

    uid() {
        return "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    },

    getAccounts() {
        let accounts = null;
        let changed = false;

        try {
            accounts = JSON.parse(localStorage.getItem(STORAGE_KEYS.accounts) || "null");
        } catch (error) {
            console.error("Could not read accounts:", error);
        }

        if (!Array.isArray(accounts)) {
            accounts = [];
            changed = true;
        }

        // Every account needs an id, or it cannot be signed in.
        accounts.forEach((account) => {
            if (!account.id) {
                account.id = FC.uid();
                changed = true;
            }
        });

        // Bring in an account saved by the older single-account version, even
        // when newer accounts already exist.
        try {
            const old = JSON.parse(localStorage.getItem(STORAGE_KEYS.user) || "null");

            if (old && old.email) {
                const email = String(old.email).toLowerCase();

                if (!accounts.some((account) => String(account.email || "").toLowerCase() === email)) {
                    const type = old.type === "Student" || !old.type || old.type === "Member" ? "Volunteer" : old.type;
                    const names = String(old.fullName || "").trim().split(/\s+/);

                    accounts.push(Object.assign({}, old, {
                        id: FC.uid(),
                        type: type,
                        firstName: old.firstName || names[0] || "",
                        lastName: old.lastName || names.slice(1).join(" "),
                        ready: Boolean(old.ready)
                    }));
                    changed = true;
                }

                localStorage.removeItem(STORAGE_KEYS.user);
            }
        } catch (error) {
            console.error("Could not migrate the old account:", error);
        }

        if (changed) {
            FC.saveAccounts(accounts);
        }

        return accounts;
    },

    saveAccounts(accounts) {
        try {
            localStorage.setItem(STORAGE_KEYS.accounts, JSON.stringify(accounts));
            return true;
        } catch (error) {
            console.error("Could not save accounts:", error);
            FC.toast("Could not save. The browser storage may be full.", "error");
            return false;
        }
    },

    // The account signed in on this tab (or null).
    getUser() {
        let id = null;

        try {
            id = sessionStorage.getItem(STORAGE_KEYS.session);
        } catch (error) {
            return null;
        }

        if (!id) {
            return null;
        }

        return FC.getAccounts().find((account) => account.id === id) || null;
    },

    // Save changes to the signed-in account (or any account with an id).
    setUser(user) {
        const accounts = FC.getAccounts();
        const index = accounts.findIndex((account) => account.id === user.id);

        if (index >= 0) {
            accounts[index] = user;
        } else {
            accounts.push(user);
        }

        return FC.saveAccounts(accounts);
    },

    // Create a new account and sign it in on this tab.
    register(user) {
        const accounts = FC.getAccounts();
        const email = String(user.email || "").toLowerCase();

        if (accounts.some((account) => String(account.email || "").toLowerCase() === email)) {
            FC.toast("An account with this email already exists. Please sign in.", "error");
            return null;
        }

        user.id = FC.uid();
        user.createdAt = new Date().toISOString();
        accounts.push(user);

        if (!FC.saveAccounts(accounts)) {
            return null;
        }

        FC.login(user.id);
        return user;
    },

    // --------------------------------------------------------
    // Login State (per tab)
    // --------------------------------------------------------

    login(id) {
        sessionStorage.setItem(STORAGE_KEYS.session, id);
    },

    logout() {
        sessionStorage.removeItem(STORAGE_KEYS.session);
        localStorage.removeItem(STORAGE_KEYS.adminLoggedIn);
        window.location.href = "UI.html";
    },

    // Returns the dashboard page for an account (Volunteer or PWD).
    dashboardFor(user) {
        const type = user && user.type ? user.type : "";
        return DASHBOARD_PAGES[type] || DEFAULT_DASHBOARD;
    },

    isLogged() {
        return Boolean(FC.getUser());
    },

    isAdminLogged() {
        return localStorage.getItem(STORAGE_KEYS.adminLoggedIn) === "1";
    },

    // --------------------------------------------------------
    // Page Protection
    // --------------------------------------------------------

    protect() {
        if (!this.isLogged()) {
            window.location.href = "login.html";
        }
    },

    adminProtect() {
        if (!this.isAdminLogged()) {
            window.location.href = "admin-login.html";
        }
    },

    // --------------------------------------------------------
    // Notifications
    // --------------------------------------------------------

    toast(message, type = "success") {
        let toast = document.querySelector(".toast");

        if (!toast) {
            toast = document.createElement("div");
            toast.className = "toast";
            toast.setAttribute("role", "status");
            toast.setAttribute("aria-live", "polite");
            document.body.appendChild(toast);
        }

        toast.textContent = message;
        toast.dataset.type = type;

        // Voice help reads messages aloud.
        try {
            if (FCVoice.enabled) {
                FCVoice.say(message, { interrupt: false });
            }
        } catch (error) {
            // voice assistant not loaded yet
        }

        clearTimeout(window.fairChanceToastTimer);

        window.fairChanceToastTimer = setTimeout(() => {
            toast.remove();
        }, 2800);
    },

    // --------------------------------------------------------
    // User Display
    // --------------------------------------------------------

    fillUser() {
        const user = this.getUser() || {};
        const displayName = user.fullName || "Your Name";
        const email = user.email || "Not set";
        const school = user.school || "Not set";
        const initials = this.getInitials(displayName);

        document.querySelectorAll("[data-user-name]").forEach((element) => {
            element.textContent = displayName;
        });

        document.querySelectorAll("[data-user-email]").forEach((element) => {
            element.textContent = email;
        });

        document.querySelectorAll("[data-user-school]").forEach((element) => {
            element.textContent = school;
        });

        document.querySelectorAll("[data-user-disability]").forEach((element) => {
            element.textContent = user.disability || "Not set";
        });

        document.querySelectorAll("[data-user-initials]").forEach((element) => {
            element.textContent = initials;
        });

        // Round avatars are too small for a full name, so show initials.
        document.querySelectorAll(".avatar[data-user-name]").forEach((element) => {
            element.textContent = initials;
        });

        document.querySelectorAll("[data-user-address]").forEach((element) => {
            element.textContent = user.addressLine || user.location || "Not set";
        });

        document.querySelectorAll("[data-user-studentid]").forEach((element) => {
            element.textContent = user.studentId || "Not set";
        });

        // Volunteers: show the selfie taken during registration.
        if (user.selfie) {
            document.querySelectorAll("[data-user-photo], .avatar").forEach((element) => {
                element.style.backgroundImage = "url(" + user.selfie + ")";
                element.style.backgroundSize = "cover";
                element.style.backgroundPosition = "center";

                if (element.classList.contains("avatar")) {
                    element.textContent = "";
                }
            });
        }
    },

    getInitials(name) {
        const words = String(name)
            .trim()
            .split(/\s+/)
            .filter(Boolean);

        if (!words.length) {
            return "FC";
        }

        if (words.length === 1) {
            return words[0].slice(0, 2).toUpperCase();
        }

        return (
            words[0].charAt(0) +
            words[words.length - 1].charAt(0)
        ).toUpperCase();
    },

    // --------------------------------------------------------
    // Profile Completion
    // --------------------------------------------------------

    updateProfileCompletion() {
        const user = this.getUser() || {};
        const checks = [
            Boolean(user.fullName && user.email),
            Boolean(user.location),
            Boolean(user.bio),
            Boolean(user.phone)
        ];

        const completed = checks.filter(Boolean).length;
        const percentage = Math.min(100, 40 + completed * 15);

        document.querySelectorAll("[data-profile-percent]").forEach((element) => {
            element.textContent = `${percentage}%`;
        });

        document.querySelectorAll("[data-progress-ring]").forEach((element) => {
            element.style.setProperty(
                "--progress",
                `${percentage}%`
            );
        });
    }
};

// ============================================================
// 3. FORM HELPERS
// ============================================================

/**
 * FUNCTION: getFormValue
 * PURPOSE: Get a named field value from a form.
 */
function getFormValue(form, name) {
    const field = form.elements[name];
    return field ? field.value.trim() : "";
}

/**
 * FUNCTION: validateForm
 * PURPOSE: Validate required form fields and show a user message when invalid.
 */
function validateForm(form) {
    if (!form.checkValidity()) {
        form.classList.add("was-validated");
        FC.toast("Please complete all required fields.", "error");
        return false;
    }

    return true;
}

// ============================================================
// 4. ADMIN LOGIN
// ============================================================

/**
 * FUNCTION: setupAdminLogin
 * PURPOSE: Connect the admin login form to the frontend-only admin session.
 */
function setupAdminLogin() {
    const form = document.querySelector("#adminForm");

    if (!form) {
        return;
    }

    form.addEventListener("submit", (event) => {
        event.preventDefault();

        if (!validateForm(form)) {
            return;
        }

        const username = getFormValue(form, "username");
        const password = form.elements.password.value;

        // Temporary frontend-only admin login.
        // Only the admin account defined in ADMIN_ACCOUNT can sign in.
        if (!username || !password) {
            FC.toast("Enter your admin login details.", "error");
            return;
        }

        if (username !== ADMIN_ACCOUNT.username || password !== ADMIN_ACCOUNT.password) {
            FC.toast("Incorrect admin username or password.", "error");
            return;
        }

        localStorage.setItem(STORAGE_KEYS.adminLoggedIn, "1");
        sessionStorage.removeItem(STORAGE_KEYS.session);

        window.location.href = "admin panel.html";
    });
}

// ============================================================
// 5. USER LOGIN
// ============================================================

/**
 * FUNCTION: setupUserLogin
 * PURPOSE: Sign in with an account that was created on the register pages.
 * The signed-in account belongs to THIS tab only, so a PWD account and a
 * Volunteer account can be open side by side in two tabs.
 */
function setupUserLogin() {
    const form = document.querySelector("#loginForm");

    if (!form) {
        return;
    }

    // "Show password" check box (helps avoid typing mistakes).
    const showPassword = form.querySelector("#showPassword");

    if (showPassword) {
        showPassword.addEventListener("change", () => {
            form.elements.password.type = showPassword.checked ? "text" : "password";
        });
    }

    form.addEventListener("submit", (event) => {
        event.preventDefault();

        if (!validateForm(form)) {
            return;
        }

        const email = getFormValue(form, "email").toLowerCase();
        const password = form.elements.password.value;
        const accounts = FC.getAccounts();

        if (!accounts.length) {
            FC.toast("No account found in this browser yet. Please create an account first.", "error");
            return;
        }

        const match = accounts.filter((item) => String(item.email || "").trim().toLowerCase() === email);

        if (!match.length) {
            FC.toast("No account uses that email. Check the spelling, or create an account.", "error");
            return;
        }

        const account = match.find((item) => String(item.password) === password);

        if (!account) {
            FC.toast("Wrong password for that email. Please try again.", "error");
            return;
        }

        FC.login(account.id);
        window.location.href = FC.dashboardFor(account);
    });
}

// ============================================================
// 6. REGISTRATION (step-by-step verification for Volunteer and PWD)
// ============================================================
//
// Creating an account is NOT a quick form. Every account goes through:
//   personal details + address  ->  (PWD: disability)  ->  live face photos
//   ->  ID number + ID photo  ->  account login details  ->  review.
// Both camera steps check that the photos are real, bright camera frames.
// Change the numbers below to make the rules stricter or looser.

const MIN_VOLUNTEER_AGE = 16;     // youngest age allowed to volunteer
const MAX_AGE = 120;
const MIN_PASSWORD_LENGTH = 8;

// Second face photo: the person must do one of these (random each visit).
const FACE_CHALLENGES = [
    "smile",
    "turn your head a little to the left",
    "turn your head a little to the right",
    "raise one hand next to your face",
    "tilt your head slightly"
];

// ---------- small checks ----------

function isValidName(value) {
    return /^\p{L}[\p{L}\s.'\u2019-]*$/u.test(String(value).trim());
}

function passwordProblem(password) {
    if (password.length < MIN_PASSWORD_LENGTH) {
        return "Password must have at least " + MIN_PASSWORD_LENGTH + " characters.";
    }
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        return "Password must contain at least one letter and one number.";
    }
    return "";
}

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = src;
    });
}

// How different are two photos? 0 = identical, 1 = completely different.
async function frameDifference(urlA, urlB) {
    const size = 32;
    const read = async (url) => {
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext("2d");
        context.drawImage(await loadImage(url), 0, 0, size, size);
        return context.getImageData(0, 0, size, size).data;
    };

    const [a, b] = await Promise.all([read(urlA), read(urlB)]);
    let total = 0;

    for (let i = 0; i < a.length; i += 4) {
        const grayA = (a[i] + a[i + 1] + a[i + 2]) / 3;
        const grayB = (b[i] + b[i + 1] + b[i + 2]) / 3;
        total += Math.abs(grayA - grayB);
    }

    return total / (size * size) / 255;
}

// ---------- the wizard engine ----------

/**
 * FUNCTION: setupWizard
 * PURPOSE: Turn a form full of .wizard-step sections into a step-by-step
 * wizard. Each step is checked before the person can continue.
 * options.validators[i] -> function returning an error message ("" = ok)
 * options.onReview(step) -> fill the review step
 * options.onSubmit() -> create the account; return an error message or ""
 */
function setupWizard(form, options) {
    const steps = [...form.querySelectorAll(".wizard-step")];
    const bar = form.querySelector(".wizard-steps");
    const errorBox = form.querySelector(".wizard-error");
    const backButton = form.querySelector("[data-wizard-back]");
    const nextButton = form.querySelector("[data-wizard-next]");
    const submitButton = form.querySelector("[data-wizard-submit]");
    const last = steps.length - 1;
    let index = 0;
    let busy = false;

    const chips = steps.map((step, number) => {
        const chip = document.createElement("li");
        chip.innerHTML = "<b></b><span></span>";
        chip.querySelector("b").textContent = String(number + 1);
        chip.querySelector("span").textContent = step.dataset.stepTitle || "Step " + (number + 1);
        bar.appendChild(chip);
        return chip;
    });

    function showError(message, control) {
        document.dispatchEvent(new CustomEvent("fc:alert", { detail: { message: message } }));
        errorBox.textContent = message;
        errorBox.classList.remove("hidden");
        errorBox.scrollIntoView({ block: "nearest", behavior: "smooth" });

        if (control && control.focus) {
            control.focus({ preventScroll: true });
        }
    }

    function clearError() {
        errorBox.textContent = "";
        errorBox.classList.add("hidden");
    }

    function show(number, silent) {
        index = number;
        steps.forEach((step, i) => step.classList.toggle("hidden", i !== number));
        chips.forEach((chip, i) => {
            chip.classList.toggle("active", i === number);
            chip.classList.toggle("done", i < number);
        });
        backButton.classList.toggle("hidden", number === 0);
        nextButton.classList.toggle("hidden", number === last);
        submitButton.classList.toggle("hidden", number !== last);
        clearError();

        if (steps[number].hasAttribute("data-review") && options.onReview) {
            options.onReview(steps[number]);
        }

        // Tells the voice assistant which step is showing.
        if (!silent) {
            document.dispatchEvent(new CustomEvent("fc:step", {
                detail: { index: number, total: steps.length, title: steps[number].dataset.stepTitle || "", element: steps[number] }
            }));
        }

        window.scrollTo({ top: Math.max(0, form.getBoundingClientRect().top + window.scrollY - 100), behavior: "smooth" });
    }

    async function validate(number) {
        const controls = [...steps[number].querySelectorAll("input, select, textarea")]
            .filter((control) => !control.disabled && control.type !== "hidden" && control.type !== "file" && !control.closest(".hidden"));

        for (const control of controls) {
            if (!control.checkValidity()) {
                showError(control.validationMessage || "Please complete this field.", control);
                return false;
            }
        }

        const check = options.validators && options.validators[number];

        if (check) {
            const message = await check();

            if (message) {
                showError(message);
                return false;
            }
        }

        clearError();
        return true;
    }

    // The red message goes away as soon as the person fixes something.
    form.addEventListener("input", clearError);
    form.addEventListener("change", clearError);
    form.addEventListener("click", (event) => {
        if (event.target.closest("[data-photo-snap]")) {
            setTimeout(clearError, 50);
        }
    });

    nextButton.addEventListener("click", async () => {
        if (busy) return;
        busy = true;
        if (await validate(index)) {
            show(index + 1);
        }
        busy = false;
    });

    backButton.addEventListener("click", () => show(Math.max(0, index - 1)));

    chips.forEach((chip, number) => {
        chip.addEventListener("click", () => {
            if (number < index) show(number);
        });
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();

        if (busy) return;

        if (index < last) {
            nextButton.click();
            return;
        }

        busy = true;
        submitButton.disabled = true;

        // Check every step again before the account is created.
        for (let number = 0; number <= last; number++) {
            if (!(await validate(number))) {
                show(number);
                await validate(number);
                busy = false;
                submitButton.disabled = false;
                return;
            }
        }

        const message = await options.onSubmit();

        if (message) {
            showError(message);
            submitButton.disabled = false;
        }

        busy = false;
    });

    show(0, true);
    return { show };
}

// ---------- pieces shared by both registrations ----------

// The "I have no middle name" checkbox.
function setupMiddleName(form) {
    const checkbox = form.elements.noMiddle;
    const field = form.elements.middleName;

    checkbox.addEventListener("change", () => {
        field.disabled = checkbox.checked;
        field.required = !checkbox.checked;
        if (checkbox.checked) {
            field.value = "";
        }
    });
}

// Picks the random instruction for face photo 2.
function setupFaceChallenge(form) {
    const challenge = FACE_CHALLENGES[Math.floor(Math.random() * FACE_CHALLENGES.length)];
    form.dataset.faceChallenge = challenge;
    form.querySelectorAll("[data-face-challenge]").forEach((element) => {
        element.textContent = challenge;
    });
}

function personalProblem(form) {
    const first = getFormValue(form, "firstName");
    const middle = getFormValue(form, "middleName");
    const last = getFormValue(form, "lastName");
    const age = Number(form.elements.age.value);
    const minAge = Number(form.dataset.minAge) || 1;

    if (!isValidName(first) || !isValidName(last)) {
        return "Names can only contain letters, spaces, periods, hyphens, and apostrophes.";
    }

    if (!form.elements.noMiddle.checked && !isValidName(middle)) {
        return "Enter your middle name, or tick \"I have no middle name\".";
    }

    if (!Number.isInteger(age) || age < minAge || age > MAX_AGE) {
        return "Age must be a whole number from " + minAge + " to " + MAX_AGE + (minAge > 1 ? " to register on this page." : ".");
    }

    return "";
}

// Face step: two live photos, taken one after the other.
function setupFaceCheck(form) {
    let tries = 0;

    return async function faceProblem() {
        const first = form.elements.selfie.value;
        const second = form.elements.selfie2.value;

        if (!first) {
            return "Take face photo 1: look straight at the camera.";
        }

        if (!second) {
            return "Take face photo 2: " + form.dataset.faceChallenge + ".";
        }

        const methods = [...form.querySelectorAll("[data-photo-capture][data-field^=selfie]")].map((box) => box.dataset.method);
        const live = methods.every((method) => method === "camera");

        // Two camera photos that look identical may be a picture of a picture.
        if (live) {
            const difference = await frameDifference(first, second);

            if (difference < 0.012) {
                tries += 1;

                if (tries < 2) {
                    return "Photos 1 and 2 look the same. Retake photo 2 and " + form.dataset.faceChallenge + ".";
                }

                form.dataset.livenessWarning = "1";   // second try: let them continue, flag for review
            }
        }

        return "";
    };
}

function addressLine(form) {
    const street = getFormValue(form, "street");
    const barangay = getFormValue(form, "barangay");
    const city = getFormValue(form, "city");
    const province = getFormValue(form, "province");
    const zip = getFormValue(form, "zip");

    return street + ", Brgy. " + barangay + ", " + city + ", " + province + (zip ? " " + zip : "");
}

function accountProblem(form) {
    const email = getFormValue(form, "email").toLowerCase();
    const password = form.elements.password.value;

    if (FC.getAccounts().some((account) => String(account.email || "").toLowerCase() === email)) {
        return "An account with this email already exists. Please sign in instead.";
    }

    const problem = passwordProblem(password);

    if (problem) {
        return problem;
    }

    if (password !== form.elements.confirmPassword.value) {
        return "The two passwords do not match.";
    }

    return "";
}

// Fields every account has (names, address, photos, login).
function collectCommon(form) {
    const first = getFormValue(form, "firstName");
    const middle = form.elements.noMiddle.checked ? "" : getFormValue(form, "middleName");
    const last = getFormValue(form, "lastName");
    const faceBoxes = [...form.querySelectorAll("[data-photo-capture][data-field^=selfie]")];

    return {
        firstName: first,
        middleName: middle,
        lastName: last,
        fullName: first + " " + last,
        fullNameWithMiddle: [first, middle, last].filter(Boolean).join(" "),
        age: Number(form.elements.age.value),
        address: {
            street: getFormValue(form, "street"),
            barangay: getFormValue(form, "barangay"),
            city: getFormValue(form, "city"),
            province: getFormValue(form, "province"),
            zip: getFormValue(form, "zip")
        },
        addressLine: addressLine(form),
        location: getFormValue(form, "barangay") + ", " + getFormValue(form, "city"),
        selfie: form.elements.selfie.value,
        selfie2: form.elements.selfie2.value,
        faceMethod: faceBoxes.every((box) => box.dataset.method === "camera") ? "camera" : "upload",
        faceChallenge: form.dataset.faceChallenge,
        livenessWarning: form.dataset.livenessWarning === "1",
        idPhoto: form.elements.idPhoto.value,
        email: getFormValue(form, "email").toLowerCase(),
        password: form.elements.password.value,
        verification: "Submitted"
    };
}

// Fills the review step with a summary and the three photos.
function fillReview(step, rows, photos) {
    const box = step.querySelector("[data-review-box]");
    box.innerHTML = "";

    const list = makeElement("dl", "review-list");
    rows.forEach(([label, value]) => {
        const row = makeElement("div", "review-row");
        row.appendChild(makeElement("dt", "", label));
        row.appendChild(makeElement("dd", "", value || "\u2014"));
        list.appendChild(row);
    });
    box.appendChild(list);

    const gallery = makeElement("div", "review-photos");
    photos.forEach(([label, source]) => {
        const figure = makeElement("figure");
        const image = document.createElement("img");
        image.alt = label;
        image.src = source;
        figure.append(image, makeElement("figcaption", "", label));
        gallery.appendChild(figure);
    });
    box.appendChild(gallery);
}

// Shows "account created" and then continues to the dashboard.
function showRegistrationSuccess(form, user) {
    const panel = document.querySelector("#successPanel");
    const target = FC.dashboardFor(user);

    document.dispatchEvent(new CustomEvent("fc:alert", {
        detail: { message: "Account created, " + user.firstName + ". Taking you to your dashboard." }
    }));
    form.classList.add("hidden");
    document.querySelectorAll("[data-hide-on-success]").forEach((element) => element.classList.add("hidden"));
    panel.classList.remove("hidden");
    panel.querySelector("[data-success-name]").textContent = user.firstName;

    const link = panel.querySelector("[data-success-link]");
    const counter = panel.querySelector("[data-success-count]");
    link.setAttribute("href", target);

    let seconds = 5;
    counter.textContent = String(seconds);

    const timer = setInterval(() => {
        seconds -= 1;
        counter.textContent = String(seconds);

        if (seconds <= 0) {
            clearInterval(timer);
            window.location.href = target;
        }
    }, 1000);

    link.addEventListener("click", () => clearInterval(timer));
    window.scrollTo({ top: 0, behavior: "smooth" });
}

// ============================================================
// 6A. VOLUNTEER REGISTRATION
// ============================================================

function setupVolunteerRegistration() {
    const form = document.querySelector("#volunteerForm");

    if (!form) {
        return;
    }

    form.dataset.minAge = String(MIN_VOLUNTEER_AGE);
    setupMiddleName(form);
    setupFaceChallenge(form);
    const faceProblem = setupFaceCheck(form);

    function idProblem() {
        const studentId = getFormValue(form, "studentId");

        if (!/^[A-Za-z0-9][A-Za-z0-9\-\/ ]{3,29}$/.test(studentId)) {
            return "Enter your student ID number (4 to 30 letters, numbers, or dashes).";
        }

        const taken = FC.getAccounts().some((account) =>
            account.type === "Volunteer" && String(account.studentId).toLowerCase() === studentId.toLowerCase()
        );

        if (taken) {
            return "A volunteer account with this student ID already exists.";
        }

        if (!form.elements.idPhoto.value) {
            return "Take a clear photo of your student ID with the camera.";
        }

        return "";
    }

    setupWizard(form, {
        validators: [
            () => personalProblem(form),
            faceProblem,
            idProblem,
            null,
            () => accountProblem(form),
            null
        ],

        onReview(step) {
            const data = collectCommon(form);
            fillReview(step, [
                ["Name", data.fullNameWithMiddle],
                ["Age", String(data.age)],
                ["Address", data.addressLine],
                ["School / Campus", getFormValue(form, "school")],
                ["Student ID", getFormValue(form, "studentId")],
                ["Status", form.elements.readyNow.value === "yes" ? "Ready to help" : "Not ready yet"],
                ["Email", data.email]
            ], [
                ["Face photo 1", data.selfie],
                ["Face photo 2", data.selfie2],
                ["Student ID", data.idPhoto]
            ]);
        },

        onSubmit() {
            const studentId = getFormValue(form, "studentId");
            const user = FC.register(Object.assign(collectCommon(form), {
                type: "Volunteer",
                age: Number(form.elements.age.value),
                school: getFormValue(form, "school"),
                studentId: studentId,
                idType: "Student ID",
                idNumber: studentId,
                readyConfirmed: true,
                ready: form.elements.readyNow.value === "yes"
            }));

            if (!user) {
                return "The account could not be created. Check the details and try again.";
            }

            showRegistrationSuccess(form, user);
            return "";
        }
    });
}

// ============================================================
// 7. PWD REGISTRATION
// ============================================================

// Short text for lists: "Deaf, Low vision +2 more".
function shortDisability(user) {
    const list = Array.isArray(user.disabilities) && user.disabilities.length
        ? user.disabilities
        : (user.disability ? [user.disability] : []);

    if (list.length <= 2) {
        return list.join(", ");
    }

    return list.slice(0, 2).join(", ") + " +" + (list.length - 2) + " more";
}

function setupPWDRegistration() {
    const form = document.querySelector("#pwdForm");

    if (!form) {
        return;
    }

    form.dataset.minAge = "1";
    setupMiddleName(form);
    setupFaceChallenge(form);
    const faceProblem = setupFaceCheck(form);
    const otherBox = form.elements.disabilityOtherText;
    const summary = form.querySelector("#disabilitySummary");
    const otherLabel = "Other (please specify)";

    function selectedDisabilities() {
        const picked = [...form.querySelectorAll("input[name=disabilities]:checked")].map((box) => box.value);

        return picked.map((value) =>
            value === otherLabel && otherBox.value.trim() ? "Other: " + otherBox.value.trim() : value
        );
    }

    // Count selections per group and show the chosen list.
    function paintDisabilities() {
        form.querySelectorAll(".dis-group").forEach((group) => {
            const count = group.querySelectorAll("input:checked").length;
            group.querySelector("[data-count]").textContent = count ? count + " selected" : "";
        });

        const picked = selectedDisabilities();
        summary.textContent = picked.length ? "Selected: " + picked.join(", ") : "Nothing selected yet.";
        otherBox.closest("[data-other-wrap]").classList.toggle("hidden", !form.elements.otherOption.checked);
    }

    form.querySelectorAll("input[name=disabilities]").forEach((box) => box.addEventListener("change", paintDisabilities));
    otherBox.addEventListener("input", paintDisabilities);
    paintDisabilities();

    function disabilityProblem() {
        if (!selectedDisabilities().length) {
            return "Choose at least one type of disability from the list.";
        }

        if (form.elements.otherOption.checked && !otherBox.value.trim()) {
            return "You chose \"Other\". Please write the type of disability.";
        }

        return "";
    }

    function idProblem() {
        const idNumber = getFormValue(form, "idNumber");

        if (!/^[A-Za-z0-9][A-Za-z0-9\-\/ ]{3,29}$/.test(idNumber)) {
            return "Enter your ID number (4 to 30 letters, numbers, or dashes).";
        }

        const type = form.elements.idType.value;
        const taken = FC.getAccounts().some((account) =>
            account.type === "PWD" && account.idType === type && String(account.idNumber).toLowerCase() === idNumber.toLowerCase()
        );

        if (taken) {
            return "A PWD account with this ID number already exists.";
        }

        if (!form.elements.idPhoto.value) {
            return "Take a clear photo of your ID with the camera.";
        }

        return "";
    }

    setupWizard(form, {
        validators: [
            () => personalProblem(form),
            disabilityProblem,
            faceProblem,
            idProblem,
            () => accountProblem(form),
            null
        ],

        onReview(step) {
            const data = collectCommon(form);
            fillReview(step, [
                ["Name", data.fullNameWithMiddle],
                ["Age", String(data.age)],
                ["Address", data.addressLine],
                ["Disability", selectedDisabilities().join(", ")],
                ["ID type", form.elements.idType.value],
                ["ID number", getFormValue(form, "idNumber")],
                ["Email", data.email]
            ], [
                ["Face photo 1", data.selfie],
                ["Face photo 2", data.selfie2],
                [form.elements.idType.value, data.idPhoto]
            ]);
        },

        onSubmit() {
            const disabilities = selectedDisabilities();
            const user = FC.register(Object.assign(collectCommon(form), {
                type: "PWD",
                age: Number(form.elements.age.value),
                disabilities: disabilities,
                disability: disabilities.join(", "),
                idType: form.elements.idType.value,
                idNumber: getFormValue(form, "idNumber"),
                voiceAssist: disabilities.some(isBlindDisability) || FCVoice.enabled
            }));

            if (!user) {
                return "The account could not be created. Check the details and try again.";
            }

            showRegistrationSuccess(form, user);
            return "";
        }
    });
}

// ============================================================
// 8. PROFILE PAGE
// ============================================================

/**
 * FUNCTION: setupProfileForm
 * PURPOSE: Load and save editable profile information.
 */
function setupProfileForm() {
    const form = document.querySelector("#profileForm");

    if (!form) {
        return;
    }

    const user = FC.getUser() || {};

    // Load saved values into the profile form.
    form.querySelectorAll("[data-user-value]").forEach((field) => {
        const key = field.dataset.userValue;

        if (user[key] !== undefined && user[key] !== null) {
            field.value = user[key];
        }
    });

    form.addEventListener("submit", (event) => {
        event.preventDefault();

        if (!validateForm(form)) {
            return;
        }

        const currentUser = FC.getUser() || {};
        const editableFields = [
            "fullName",
            "email",
            "phone",
            "location",
            "bio"
        ];

        editableFields.forEach((key) => {
            const field = form.elements[key];

            if (field) {
                currentUser[key] = field.value.trim();
            }
        });

        FC.setUser(currentUser);
        FC.fillUser();
        FC.updateProfileCompletion();
        FC.toast("Profile changes saved successfully.");
    });
}

// ============================================================
// 9. QUICK LOCATION SAVE
// ============================================================

/**
 * FUNCTION: setupQuickLocation
 * PURPOSE: Save the quick location field from the profile UI.
 */
function setupQuickLocation() {
    document.querySelectorAll("[data-save-location]").forEach((button) => {
        button.addEventListener("click", () => {
            const input = document.querySelector("#locationQuick");
            const user = FC.getUser() || {};

            if (!input) {
                return;
            }

            user.location = input.value.trim();
            FC.setUser(user);
            FC.updateProfileCompletion();
            FC.toast("Location saved successfully.");
        });
    });
}

// ============================================================
// 10. GLOBAL SEARCH
// ============================================================

/**
 * FUNCTION: setupGlobalSearch
 * PURPOSE: Filter searchable UI items while the user types.
 */
function setupGlobalSearch() {
    const search = document.querySelector("[data-global-search]");

    if (!search) {
        return;
    }

    search.addEventListener("input", () => {
        const query = search.value.trim().toLowerCase();

        document.querySelectorAll("[data-search-item]").forEach((item) => {
            const content = item.textContent.toLowerCase();
            item.style.display = content.includes(query) ? "" : "none";
        });
    });
}

// ============================================================
// 11. DEMO BUTTONS
// ============================================================

/**
 * FUNCTION: setupDemoActions
 * PURPOSE: Handle buttons that currently display prototype/demo messages.
 */
function setupDemoActions() {
    document.querySelectorAll("[data-demo-action]").forEach((button) => {
        button.addEventListener("click", (event) => {
            event.preventDefault();
            FC.toast(button.dataset.demoAction);
        });
    });
}

// ============================================================
// 12. LOGOUT BUTTONS
// ============================================================

/**
 * FUNCTION: setupLogout
 * PURPOSE: Handle all logout links and buttons.
 */
function setupLogout() {
    document.querySelectorAll("[data-logout]").forEach((button) => {
        button.addEventListener("click", (event) => {
            event.preventDefault();
            FC.logout();
        });
    });
}

// ============================================================
// 13. ADMIN DASHBOARD CONTROLS
// ============================================================

/**
 * FUNCTION: setupAdminDashboard
 * PURPOSE:
 * - Connect the new admin dashboard to the admin panel.
 * - Provide a safe refresh action while no database exists.
 * - Support sidebar section scrolling.
 *
 * IMPORTANT:
 * No sample users or fake records are created here.
 * Real records can be loaded later from PHP/MySQL.
 */
function setupAdminDashboard() {
    const dashboard = document.querySelector(".admin-dashboard-shell");

    if (!dashboard) {
        return;
    }

    // --------------------------------------------------------
    // Refresh button
    // --------------------------------------------------------
    const refreshButton = document.querySelector("#refreshRecords");

    if (refreshButton) {
        refreshButton.addEventListener("click", () => {
            FC.toast(
                "No database records are available to refresh yet."
            );
        });
    }

    // --------------------------------------------------------
    // Record status filter
    // --------------------------------------------------------
    const statusFilter = document.querySelector("#recordStatus");

    if (statusFilter) {
        statusFilter.addEventListener("change", () => {
            const selectedText =
                statusFilter.options[statusFilter.selectedIndex].text;

            FC.toast(
                `Filter selected: ${selectedText}. Database data will appear here later.`
            );
        });
    }

    // --------------------------------------------------------
    // Sidebar section scrolling
    // --------------------------------------------------------
    document.querySelectorAll("[data-scroll-target]").forEach((link) => {
        link.addEventListener("click", (event) => {
            event.preventDefault();

            const targetId = link.dataset.scrollTarget;
            const target = document.getElementById(targetId);

            if (target) {
                target.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
            }
        });
    });
}

// ============================================================
// 14. ACTIVE SIDEBAR NAVIGATION
// ============================================================

/**
 * FUNCTION: setupNavigation
 * PURPOSE: Set the active sidebar navigation item for the current page.
 */
function setupNavigation() {
    const page = document.body.dataset.page;

    if (!page) {
        return;
    }

    document.querySelectorAll("[data-nav]").forEach((link) => {
        const href = link.getAttribute("href") || "";
        const fileName = href.split("/").pop() || "";
        const linkPage = fileName
            .replace(".html", "")
            .replace(/\s+/g, "-")
            .toLowerCase();

        const currentPage = String(page)
            .replace(/\s+/g, "-")
            .toLowerCase();

        link.classList.toggle("active", linkPage === currentPage);
    });
}

// ============================================================
// 14B. DASHBOARD LINKS AND ACCOUNT GUARD
// ============================================================

/**
 * FUNCTION: setupDashboardLinks
 * PURPOSE: Point every "Dashboard" link and logo link at the dashboard
 * that belongs to the signed-in account (volunteer or PWD).
 * Must run before setupNavigation so the active link is correct.
 */
function setupDashboardLinks() {
    const target = FC.dashboardFor(FC.getUser());
    const dashboardFiles = Object.values(DASHBOARD_PAGES).concat(DEFAULT_DASHBOARD);

    document.querySelectorAll("a[href]").forEach((link) => {
        const href = link.getAttribute("href");

        if (dashboardFiles.includes(href)) {
            link.setAttribute("href", target);
        }
    });
}

/**
 * FUNCTION: guardDashboardAccount
 * PURPOSE: If a signed-in account opens the wrong dashboard (for example
 * a PWD account opening the volunteer dashboard), send it to its own.
 */
function guardDashboardAccount() {
    const page = document.body.dataset.dashboardPage;

    if (!page || !FC.isLogged()) {
        return;
    }

    const correct = FC.dashboardFor(FC.getUser());

    if (correct !== page) {
        window.location.replace(correct);
    }
}

// ============================================================
// 15. PAGE PROTECTION
// ============================================================

/**
 * FUNCTION: setupPageProtection
 * PURPOSE: Protect user and admin pages when no valid local session exists.
 */
function setupPageProtection() {
    const body = document.body;

    if (body.dataset.protected === "1") {
        FC.protect();
    }

    if (body.dataset.adminProtected === "1") {
        FC.adminProtect();
    }

    // Pages that either a signed-in user OR a signed-in admin may open.
    if (body.dataset.anyProtected === "1" && !FC.isLogged() && !FC.isAdminLogged()) {
        window.location.href = "login.html";
    }
}


// ============================================================
// 16. THEME ENGINE (colors + interface options)
// ============================================================

/**
 * OBJECT: FCTheme
 * PURPOSE: Load, save, and apply the website theme.
 *
 * Main functions you can call from anywhere:
 *   FCTheme.load()            -> read the saved theme (or defaults)
 *   FCTheme.apply(theme)      -> paint a theme on the current page
 *   FCTheme.set({key: value}) -> change settings, apply, and save
 *   FCTheme.reset()           -> go back to the default theme
 *
 * Saved in localStorage under "fc_theme", so every page that loads
 * script.js uses the same theme automatically.
 */
const FCTheme = {

    defaults: {
        primary: "#8b5cf6",     // main accent color
        secondary: "#f97316",   // second accent color
        mode: "dark",           // dark | black | light | auto
        radius: "default",      // sharp | default | soft
        density: "comfortable", // comfortable | compact
        font: "default",        // default | system | rounded | serif | mono
        sidebar: "full",        // full | compact (icons only)
        motion: "on"            // on | off (animations)
    },

    presets: {
        violet:  { name: "Violet & Orange", primary: "#8b5cf6", secondary: "#f97316" },
        ocean:   { name: "Ocean",            primary: "#3b82f6", secondary: "#06b6d4" },
        forest:  { name: "Forest",           primary: "#22c55e", secondary: "#eab308" },
        rose:    { name: "Rose",             primary: "#ec4899", secondary: "#f59e0b" },
        crimson: { name: "Crimson",          primary: "#ef4444", secondary: "#f97316" },
        teal:    { name: "Teal & Violet",    primary: "#14b8a6", secondary: "#8b5cf6" },
        sunset:  { name: "Sunset",           primary: "#f97316", secondary: "#ec4899" },
        slate:   { name: "Slate",            primary: "#64748b", secondary: "#94a3b8" }
    },

    allowed: {
        mode: ["dark", "black", "light", "auto"],
        radius: ["sharp", "default", "soft"],
        density: ["comfortable", "compact"],
        font: ["default", "system", "rounded", "serif", "mono"],
        sidebar: ["full", "compact"],
        motion: ["on", "off"]
    },

    // ---------- Color helpers ----------

    isHex(value) {
        return /^#[0-9a-f]{6}$/i.test(String(value));
    },

    hexToRgb(hex) {
        const n = parseInt(hex.slice(1), 16);
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    },

    rgbToHex(rgb) {
        return "#" + rgb
            .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
            .join("");
    },

    // Mix two hex colors. amount 0 = first color, 1 = second color.
    mix(hexA, hexB, amount) {
        const a = this.hexToRgb(hexA);
        const b = this.hexToRgb(hexB);
        return this.rgbToHex(a.map((v, i) => v + (b[i] - v) * amount));
    },

    // ---------- Load / save ----------

    sanitize(input) {
        const theme = Object.assign({}, this.defaults, input || {});

        if (!this.isHex(theme.primary)) theme.primary = this.defaults.primary;
        if (!this.isHex(theme.secondary)) theme.secondary = this.defaults.secondary;

        Object.keys(this.allowed).forEach((key) => {
            if (!this.allowed[key].includes(theme[key])) {
                theme[key] = this.defaults[key];
            }
        });

        theme.primary = theme.primary.toLowerCase();
        theme.secondary = theme.secondary.toLowerCase();
        return theme;
    },

    load() {
        try {
            return this.sanitize(JSON.parse(localStorage.getItem(STORAGE_KEYS.theme) || "null"));
        } catch (error) {
            return this.sanitize(null);
        }
    },

    save(theme) {
        try {
            localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
        } catch (error) {
            console.error("Could not save the theme:", error);
        }
    },

    // Which preset matches the current colors? Returns "custom" if none.
    presetFor(theme) {
        const found = Object.keys(this.presets).find((id) => {
            const preset = this.presets[id];
            return preset.primary === theme.primary && preset.secondary === theme.secondary;
        });
        return found || "custom";
    },

    resolveMode(mode) {
        if (mode !== "auto") {
            return mode;
        }
        const prefersLight = window.matchMedia &&
            window.matchMedia("(prefers-color-scheme: light)").matches;
        return prefersLight ? "light" : "dark";
    },

    // ---------- Apply ----------

    apply(input) {
        const theme = this.sanitize(input);
        const root = document.documentElement;
        const mode = this.resolveMode(theme.mode);

        const primary2 = this.mix(theme.primary, "#000000", 0.28);
        const accentLight = mode === "light"
            ? this.mix(theme.primary, "#000000", 0.35)
            : this.mix(theme.primary, "#ffffff", 0.6);

        root.style.setProperty("--purple", theme.primary);
        root.style.setProperty("--purple2", primary2);
        root.style.setProperty("--orange", theme.secondary);
        root.style.setProperty("--primary-rgb", this.hexToRgb(theme.primary).join(","));
        root.style.setProperty("--primary2-rgb", this.hexToRgb(primary2).join(","));
        root.style.setProperty("--secondary-rgb", this.hexToRgb(theme.secondary).join(","));
        root.style.setProperty("--accent-light", accentLight);

        root.dataset.mode = mode;
        root.dataset.radius = theme.radius;
        root.dataset.density = theme.density;
        root.dataset.font = theme.font;
        root.dataset.sidebar = theme.sidebar;
        root.dataset.motion = theme.motion;
        root.style.colorScheme = mode === "light" ? "light" : "dark";

        return theme;
    },

    // Change one or more settings, then apply and save them.
    set(changes) {
        const theme = this.sanitize(Object.assign({}, this.load(), changes));
        this.apply(theme);
        this.save(theme);
        return theme;
    },

    reset() {
        try {
            localStorage.removeItem(STORAGE_KEYS.theme);
        } catch (error) {
            console.error(error);
        }
        return this.apply(this.defaults);
    }
};

// Apply the saved theme as early as possible to avoid a color flash.
FCTheme.apply(FCTheme.load());

// Keep "Auto" mode in sync with the device, and sync other open tabs.
if (window.matchMedia) {
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const onSchemeChange = () => {
        if (FCTheme.load().mode === "auto") {
            FCTheme.apply(FCTheme.load());
        }
    };
    if (media.addEventListener) {
        media.addEventListener("change", onSchemeChange);
    }
}

window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEYS.theme) {
        FCTheme.apply(FCTheme.load());
    }
});

// ============================================================
// 17. SETTINGS PAGE CONTROLS
// ============================================================

/**
 * FUNCTION: setupSettingsPage
 * PURPOSE: Connect every control on settings.html to FCTheme.
 */
function setupSettingsPage() {
    if (document.body.dataset.page !== "settings") {
        return;
    }

    // Admins see the admin links, signed-in users see the user links.
    const adminOnly = FC.isAdminLogged() && !FC.isLogged();
    document.querySelectorAll("[data-user-only]").forEach((el) => el.classList.toggle("hidden", adminOnly));
    document.querySelectorAll("[data-admin-only]").forEach((el) => el.classList.toggle("hidden", !adminOnly));

    const brand = document.querySelector(".sidebar .brand");
    if (brand && adminOnly) {
        brand.setAttribute("href", "admindashboard.html");
    }

    const presetGrid = document.querySelector("#presetGrid");
    const primaryInput = document.querySelector("#colorPrimary");
    const secondaryInput = document.querySelector("#colorSecondary");
    const primaryText = document.querySelector("#colorPrimaryText");
    const secondaryText = document.querySelector("#colorSecondaryText");
    const motionToggle = document.querySelector("#motionToggle");

    // Build the preset swatches from FCTheme.presets.
    if (presetGrid) {
        presetGrid.innerHTML = "";
        Object.keys(FCTheme.presets).forEach((id) => {
            const preset = FCTheme.presets[id];
            const button = document.createElement("button");
            button.type = "button";
            button.className = "preset";
            button.dataset.preset = id;
            button.style.setProperty("--c1", preset.primary);
            button.style.setProperty("--c2", preset.secondary);
            button.innerHTML = '<span class="dot"></span><span></span>';
            button.lastElementChild.textContent = preset.name;
            presetGrid.appendChild(button);
        });
    }

    // Show the saved settings on every control.
    function refreshControls() {
        const theme = FCTheme.load();
        const activePreset = FCTheme.presetFor(theme);

        document.querySelectorAll(".preset").forEach((button) => {
            button.classList.toggle("active", button.dataset.preset === activePreset);
        });

        if (primaryInput) primaryInput.value = theme.primary;
        if (secondaryInput) secondaryInput.value = theme.secondary;
        if (primaryText) primaryText.textContent = theme.primary;
        if (secondaryText) secondaryText.textContent = theme.secondary;

        document.querySelectorAll(".seg[data-setting]").forEach((group) => {
            const key = group.dataset.setting;
            group.querySelectorAll("button").forEach((button) => {
                button.classList.toggle("active", button.dataset.value === theme[key]);
            });
        });

        if (motionToggle) motionToggle.checked = theme.motion === "on";
    }

    let saveTimer = null;
    function change(changes, message) {
        FCTheme.set(changes);
        refreshControls();

        // Small delay so dragging the color picker does not spam toasts.
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => FC.toast(message || "Settings saved."), 350);
    }

    // Preset swatches
    if (presetGrid) {
        presetGrid.addEventListener("click", (event) => {
            const button = event.target.closest(".preset");
            if (!button) return;
            const preset = FCTheme.presets[button.dataset.preset];
            change({ primary: preset.primary, secondary: preset.secondary }, preset.name + " theme applied.");
        });
    }

    // Custom colors
    if (primaryInput) {
        primaryInput.addEventListener("input", () => change({ primary: primaryInput.value }, "Custom colors saved."));
    }
    if (secondaryInput) {
        secondaryInput.addEventListener("input", () => change({ secondary: secondaryInput.value }, "Custom colors saved."));
    }

    // Segmented option buttons (mode, radius, density, font, sidebar)
    document.querySelectorAll(".seg[data-setting]").forEach((group) => {
        group.addEventListener("click", (event) => {
            const button = event.target.closest("button[data-value]");
            if (!button) return;
            change({ [group.dataset.setting]: button.dataset.value });
        });
    });

    // Animations switch
    if (motionToggle) {
        motionToggle.addEventListener("change", () => {
            change({ motion: motionToggle.checked ? "on" : "off" },
                motionToggle.checked ? "Animations turned on." : "Animations turned off.");
        });
    }

    // Reset button
    const resetButton = document.querySelector("#resetTheme");
    if (resetButton) {
        resetButton.addEventListener("click", () => {
            FCTheme.reset();
            refreshControls();
            FC.toast("Theme reset to default.");
        });
    }

    // Re-run when the system theme changes (Auto mode) or another tab edits it.
    window.addEventListener("storage", refreshControls);

    refreshControls();
}


// ============================================================
// 19. HOME PAGE (UI.html): navbar, hero slider, account links
// ============================================================

/**
 * FUNCTION: setupHomeNavbar
 * PURPOSE: Solid navbar after scrolling, mobile menu, and account-aware
 * buttons (Sign In becomes Dashboard when someone is signed in).
 */
function setupHomeNavbar() {
    const navbar = document.getElementById("navbar");
    const toggle = document.getElementById("menu-toggle");

    if (!navbar) {
        return;
    }

    window.addEventListener("scroll", () => {
        navbar.classList.toggle("scrolled", window.scrollY > 10);
    }, { passive: true });
    navbar.classList.toggle("scrolled", window.scrollY > 10);

    function closeMenu() {
        navbar.classList.remove("open");
        if (toggle) {
            toggle.setAttribute("aria-expanded", "false");
            toggle.textContent = "☰";
        }
    }

    if (toggle) {
        toggle.addEventListener("click", () => {
            const open = navbar.classList.toggle("open");
            toggle.setAttribute("aria-expanded", String(open));
            toggle.textContent = open ? "✕" : "☰";
        });
    }

    navbar.querySelectorAll(".nav-links a").forEach((link) => link.addEventListener("click", closeMenu));

    // Signed-in visitors go straight to their own dashboard.
    const loginLink = navbar.querySelector(".nav-login");
    const startButton = navbar.querySelector(".nav-btn");
    const adminOnly = FC.isAdminLogged() && !FC.isLogged();

    if (FC.isLogged() || adminOnly) {
        if (loginLink) {
            loginLink.textContent = adminOnly ? "Admin Dashboard" : "My Dashboard";
            loginLink.setAttribute("href", adminOnly ? "admindashboard.html" : FC.dashboardFor(FC.getUser()));
        }
        if (startButton) {
            startButton.classList.add("hidden");
        }
    }
}

/**
 * FUNCTION: setupHeroSlider
 * PURPOSE: Hero carousel with background images, text, side cards,
 * numbered steps, previous/next, pause, swipe, and autoplay progress bar.
 */
function setupHeroSlider() {
    const hero = document.getElementById("home");

    if (!hero || !hero.querySelector(".hero-bg")) {
        return;
    }

    const bgs = [...hero.querySelectorAll(".hero-bg")];
    const texts = [...hero.querySelectorAll(".hero-text")];
    const cards = [...hero.querySelectorAll(".hero-card")];
    const steps = [...hero.querySelectorAll(".hero-step")];
    const navLinks = [...document.querySelectorAll(".nav-links a[data-go]")];
    const track = hero.querySelector(".hero-track");
    const bar = hero.querySelector(".hero-progress span");
    const current = hero.querySelector(".hero-count-current");
    const copy = document.getElementById("hero-copy");
    const pauseButton = document.getElementById("hero-pause");
    const total = bgs.length;

    // If a remote photo cannot load, hide it so the gradient shows instead
    // of a broken-image icon (the background falls back to background.jpg).
    hero.querySelectorAll(".hero-card img").forEach((img) => {
        const hide = () => { img.style.display = "none"; };
        img.addEventListener("error", hide);
        if (img.complete && img.naturalWidth === 0 && img.currentSrc) {
            hide();
        }
    });

    const PAUSE_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg>';
    const PLAY_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M8 5l12 7-12 7z"/></svg>';

    let index = 0;
    let userPaused = window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        FCTheme.load().motion === "off";
    let hovering = false;
    let focused = false;

    function layout() {
        const gap = parseFloat(getComputedStyle(track).columnGap) || 20;
        track.style.transform = "translateX(" + (-index * (cards[0].offsetWidth + gap)) + "px)";
    }

    function restartBar() {
        bar.style.animation = "none";
        void bar.offsetWidth;
        bar.style.animation = "";
    }

    function go(n) {
        index = (n + total) % total;
        bgs.forEach((el, i) => el.classList.toggle("is-active", i === index));
        texts.forEach((el, i) => el.classList.toggle("is-active", i === index));
        cards.forEach((el, i) => el.classList.toggle("is-active", i === index));
        navLinks.forEach((el) => el.classList.toggle("active", Number(el.dataset.go) === index));
        steps.forEach((el, i) => {
            el.classList.toggle("is-active", i === index);
            if (i === index) {
                el.setAttribute("aria-current", "true");
            } else {
                el.removeAttribute("aria-current");
            }
        });
        current.textContent = String(index + 1).padStart(2, "0");
        layout();
        restartBar();
    }

    function updatePause() {
        hero.classList.toggle("is-paused", userPaused || hovering || focused);
        copy.setAttribute("aria-live", userPaused ? "polite" : "off");
        pauseButton.setAttribute("aria-label", userPaused ? "Play slideshow" : "Pause slideshow");

        // Only swap the icon when it really changes, so a click that is
        // in progress (hover/focus also call this) is never interrupted.
        const icon = userPaused ? PLAY_ICON : PAUSE_ICON;
        if (pauseButton.dataset.icon !== (userPaused ? "play" : "pause")) {
            pauseButton.innerHTML = icon;
            pauseButton.dataset.icon = userPaused ? "play" : "pause";
        }
    }

    // Autoplay moves on when the progress bar finishes.
    bar.addEventListener("animationend", () => go(index + 1));

    document.getElementById("hero-prev").addEventListener("click", () => go(index - 1));
    document.getElementById("hero-next").addEventListener("click", () => go(index + 1));
    pauseButton.addEventListener("click", () => {
        userPaused = !userPaused;
        updatePause();
    });

    // Steps, cards, and top-menu links all jump to a slide.
    document.querySelectorAll("[data-go]").forEach((el) =>
        el.addEventListener("click", () => go(Number(el.dataset.go)))
    );

    hero.querySelectorAll(".bookmark").forEach((button) =>
        button.addEventListener("click", () => {
            const pressed = button.getAttribute("aria-pressed") !== "true";
            button.setAttribute("aria-pressed", String(pressed));
            FC.toast(pressed ? "Saved." : "Removed from saved.");
        })
    );

    // Pause while hovering or using the keyboard inside the hero.
    hero.addEventListener("mouseenter", () => { hovering = true; updatePause(); });
    hero.addEventListener("mouseleave", () => { hovering = false; updatePause(); });
    hero.addEventListener("focusin", (event) => { focused = event.target.matches(":focus-visible"); updatePause(); });
    hero.addEventListener("focusout", () => { focused = false; updatePause(); });

    hero.addEventListener("keydown", (event) => {
        if (event.key === "ArrowRight") go(index + 1);
        if (event.key === "ArrowLeft") go(index - 1);
    });

    // Swipe on touch screens.
    let startX = null;
    hero.addEventListener("touchstart", (event) => { startX = event.touches[0].clientX; }, { passive: true });
    hero.addEventListener("touchend", (event) => {
        if (startX === null) return;
        const dx = event.changedTouches[0].clientX - startX;
        if (Math.abs(dx) > 50) go(index + (dx < 0 ? 1 : -1));
        startX = null;
    });

    window.addEventListener("resize", layout);
    updatePause();
    layout();
}


// ============================================================
// 20. ROLE FEATURES: PWD ASSISTANCE AND VOLUNTEER REQUESTS
// ============================================================
//
// How help requests travel (no database yet):
//   1. A PWD account sends a request from assistance.html.
//   2. It is saved in localStorage ("fc_requests") with status "Pending".
//   3. Every Volunteer whose status is "Ready" sees it on requests.html
//      and can Accept or Decline it. The first volunteer to accept wins.
//   4. The PWD sees the new status (and the volunteer's name) right away.
// Tabs of the same browser update each other live. When PHP/MySQL is
// connected, replace getRequests/saveRequests with server calls.

/** True when a PWD account is signed in on this tab. */
function isPwdAccount() {
    const user = FC.getUser();
    return Boolean(user && user.type === "PWD");
}

/** True when a Volunteer account is signed in on this tab. */
function isVolunteerAccount() {
    const user = FC.getUser();
    return Boolean(user && user.type === "Volunteer");
}

/**
 * FUNCTION: setupRoleOnly
 * PURPOSE: Show elements marked data-pwd-only to PWD accounts and
 * data-volunteer-only to Volunteer accounts. Everyone else never sees them.
 */
function setupRoleOnly() {
    const pwd = isPwdAccount();
    const volunteer = isVolunteerAccount();

    document.querySelectorAll("[data-pwd-only]").forEach((element) => {
        element.classList.toggle("hidden", !pwd);
    });

    document.querySelectorAll("[data-volunteer-only]").forEach((element) => {
        element.classList.toggle("hidden", !volunteer);
    });
}

/**
 * FUNCTION: guardRolePage
 * PURPOSE: Pages with data-pwd-page="1" are for PWD accounts only, and
 * pages with data-volunteer-page="1" are for Volunteer accounts only.
 * Any other signed-in account is sent to its own dashboard.
 */
function guardRolePage() {
    const data = document.body.dataset;

    if (!FC.isLogged()) {
        return;
    }

    if ((data.pwdPage === "1" && !isPwdAccount()) ||
        (data.volunteerPage === "1" && !isVolunteerAccount())) {
        window.location.replace(FC.dashboardFor(FC.getUser()));
    }
}

// ---------- Shared request storage ----------

function getRequests() {
    try {
        const data = JSON.parse(localStorage.getItem(STORAGE_KEYS.requests) || "[]");
        return Array.isArray(data) ? data : [];
    } catch (error) {
        return [];
    }
}

function saveRequests(requests) {
    try {
        localStorage.setItem(STORAGE_KEYS.requests, JSON.stringify(requests));
        notifyDataChanged();
        return true;
    } catch (error) {
        console.error("Could not save requests:", error);
        FC.toast("Could not save the request. Browser storage may be full.", "error");
        return false;
    }
}

// Tell this tab that accounts or requests changed (other tabs get the
// browser's "storage" event automatically).
function notifyDataChanged() {
    document.dispatchEvent(new CustomEvent("fc:data-changed"));
}

function onDataChange(callback) {
    document.addEventListener("fc:data-changed", callback);

    window.addEventListener("storage", (event) => {
        if (event.key === STORAGE_KEYS.requests || event.key === STORAGE_KEYS.accounts) {
            callback();
        }
    });
}

function readyVolunteers() {
    return FC.getAccounts().filter((account) => account.type === "Volunteer" && account.ready);
}

// Pending requests this volunteer can still act on (only when Ready).
function incomingFor(volunteer) {
    if (!volunteer || !volunteer.ready) {
        return [];
    }

    return getRequests().filter((request) =>
        request.status === "Pending" && !(request.declinedBy || []).includes(volunteer.id)
    );
}

function timeAgo(iso) {
    const seconds = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));

    if (seconds < 60) return "just now";
    if (seconds < 3600) return Math.floor(seconds / 60) + " min ago";
    if (seconds < 86400) return Math.floor(seconds / 3600) + " hr ago";
    return Math.floor(seconds / 86400) + " day(s) ago";
}

function makeElement(tag, className, text) {
    const element = document.createElement(tag);

    if (className) {
        element.className = className;
    }

    if (text !== undefined) {
        element.textContent = text;
    }

    return element;
}

// ---------- Camera / photo capture ----------

/**
 * FUNCTION: setupPhotoCapture
 * PURPOSE: Live camera capture for the registration forms (face photos and
 * ID photo). Each [data-photo-capture] box opens the camera, takes a photo,
 * checks that it is not black or covered, and keeps it (shrunk to a small
 * JPEG) in its hidden input. If the camera cannot open, an upload button
 * appears so nobody gets stuck. box.dataset.method records "camera" or
 * "upload".
 */
function setupPhotoCapture() {
    const boxes = [...document.querySelectorAll("[data-photo-capture]")];

    if (!boxes.length) {
        return;
    }

    const stoppers = [];

    boxes.forEach((box) => {
        const field = box.querySelector("input[type=hidden]");
        const video = box.querySelector("video");
        const preview = box.querySelector("img");
        const placeholder = box.querySelector(".photo-placeholder");
        const startButton = box.querySelector("[data-photo-start]");
        const snapButton = box.querySelector("[data-photo-snap]");
        const retakeButton = box.querySelector("[data-photo-retake]");
        const upload = box.querySelector(".photo-upload");
        const fileInput = upload.querySelector("input");
        const note = box.querySelector(".photo-note");
        const facing = box.dataset.facing || "user";
        const maxWidth = Number(box.dataset.max) || 520;
        let stream = null;

        function show(element, visible) {
            element.classList.toggle("hidden", !visible);
        }

        function stopCamera() {
            if (stream) {
                stream.getTracks().forEach((track) => track.stop());
                stream = null;
            }
            video.srcObject = null;
        }

        stoppers.push(stopCamera);

        function setState(state) {
            box.classList.toggle("is-live", state === "live");
            show(placeholder, state === "idle");
            show(video, state === "live");
            show(preview, state === "done");
            show(startButton, state === "idle" || state === "error");
            show(snapButton, state === "live");
            show(retakeButton, state === "done");
        }

        function setNote(message, isError) {
            note.textContent = message || "";
            note.classList.toggle("error", Boolean(isError));

            if (message) {
                document.dispatchEvent(new CustomEvent("fc:alert", { detail: { message: message } }));
            }
        }

        // Average brightness 0-255 of a canvas (to reject black photos).
        function brightness(canvas) {
            const small = document.createElement("canvas");
            small.width = 16;
            small.height = 16;
            const context = small.getContext("2d");
            context.drawImage(canvas, 0, 0, 16, 16);
            const data = context.getImageData(0, 0, 16, 16).data;
            let total = 0;

            for (let i = 0; i < data.length; i += 4) {
                total += (data[i] + data[i + 1] + data[i + 2]) / 3;
            }

            return total / 256;
        }

        // Shrink any image source to a small JPEG so it fits in storage.
        function keepPhoto(source, width, height, method) {
            const scale = Math.min(1, maxWidth / width);
            const canvas = document.createElement("canvas");
            canvas.width = Math.round(width * scale);
            canvas.height = Math.round(height * scale);
            canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);

            if (brightness(canvas) < 22) {
                setNote("That photo is almost black. Move to a brighter place, uncover the camera, and try again.", true);
                return false;
            }

            const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
            field.value = dataUrl;
            preview.src = dataUrl;
            box.dataset.method = method;
            stopCamera();
            setState("done");
            setNote("Photo saved.");
            return true;
        }

        async function startCamera() {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                setState("error");
                show(upload, true);
                setNote("The camera cannot open on this address (it needs https or http://localhost). You can upload a photo instead.", true);
                return;
            }

            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    video: { facingMode: facing === "environment" ? { ideal: "environment" } : "user", width: { ideal: 1280 } },
                    audio: false
                });
                video.srcObject = stream;
                await video.play();
                setState("live");
                setNote((box.dataset.liveHint || "Press Take photo when you are ready.")
                    + (FCVoice.enabled ? " You can also say: take photo." : ""));

                if (FCVoice.enabled) {
                    snapButton.focus({ preventScroll: true });
                }
            } catch (error) {
                stopCamera();
                setState("error");
                show(upload, true);
                setNote("Could not open the camera. Allow camera access in your browser, or upload a photo instead.", true);
            }
        }

        startButton.addEventListener("click", startCamera);

        snapButton.addEventListener("click", () => {
            if (!video.videoWidth) {
                setNote("The camera is still starting. Try again in a second.", true);
                return;
            }
            keepPhoto(video, video.videoWidth, video.videoHeight, "camera");
        });

        retakeButton.addEventListener("click", () => {
            field.value = "";
            delete box.dataset.method;
            preview.removeAttribute("src");
            setNote("");
            startCamera();
        });

        fileInput.addEventListener("change", async () => {
            const file = fileInput.files && fileInput.files[0];

            if (!file) {
                return;
            }

            try {
                const reader = new FileReader();
                const url = await new Promise((resolve, reject) => {
                    reader.onload = () => resolve(reader.result);
                    reader.onerror = reject;
                    reader.readAsDataURL(file);
                });
                const image = await loadImage(url);
                keepPhoto(image, image.naturalWidth, image.naturalHeight, "upload");
            } catch (error) {
                setNote("That file is not a usable image.", true);
            }
        });

        setState("idle");
    });

    window.addEventListener("pagehide", () => stoppers.forEach((stop) => stop()));
}

// ---------- Volunteer: Ready / Not ready status ----------

/**
 * FUNCTION: setupReadyStatus
 * PURPOSE: The Ready / Not ready switch. Only Ready volunteers receive
 * new help requests.
 */
function setupReadyStatus() {
    const toggles = [...document.querySelectorAll("[data-ready-toggle]")];

    if (!toggles.length || !isVolunteerAccount()) {
        return;
    }

    function paint() {
        const me = FC.getUser();

        if (!me) {
            return;
        }

        toggles.forEach((toggle) => { toggle.checked = Boolean(me.ready); });

        document.querySelectorAll("[data-ready-pill]").forEach((element) => {
            element.textContent = me.ready ? "Ready to help" : "Not ready";
            element.classList.toggle("on", Boolean(me.ready));
        });

        document.querySelectorAll("[data-ready-text]").forEach((element) => {
            element.textContent = me.ready
                ? "You will receive new help requests from PWD accounts."
                : "You will not receive new requests until you switch to Ready.";
        });
    }

    toggles.forEach((toggle) => {
        toggle.addEventListener("change", () => {
            const me = FC.getUser();
            me.ready = toggle.checked;
            me.readyUpdatedAt = new Date().toISOString();
            FC.setUser(me);
            paint();
            notifyDataChanged();
            FC.toast(me.ready ? "You are now Ready to help." : "You are now Not ready.");
        });
    });

    onDataChange(paint);
    paint();
}

// ---------- Volunteer: counts, bell badge, live alerts ----------

/**
 * FUNCTION: setupVolunteerLive
 * PURPOSE: Keep the bell badge and the dashboard numbers up to date, and
 * show a message when a new help request arrives.
 */
function setupVolunteerLive() {
    if (!isVolunteerAccount()) {
        return;
    }

    const bell = document.querySelector(".top-actions .icon-btn");
    let known = new Set(incomingFor(FC.getUser()).map((request) => request.id));

    if (bell) {
        bell.removeAttribute("data-demo-action");
        bell.setAttribute("aria-label", "Help requests");
        bell.addEventListener("click", () => { window.location.href = "requests.html"; });
    }

    function setText(selector, value) {
        document.querySelectorAll(selector).forEach((element) => { element.textContent = String(value); });
    }

    function update(announce) {
        const me = FC.getUser();

        if (!me) {
            return;
        }

        const incoming = incomingFor(me);
        const mine = getRequests().filter((request) => request.acceptedBy === me.id);

        setText("[data-stat=incoming]", incoming.length);
        setText("[data-stat=active]", mine.filter((request) => request.status === "Accepted").length);
        setText("[data-stat=completed]", mine.filter((request) => request.status === "Completed").length);

        if (bell) {
            let badge = bell.querySelector(".notif-count");

            if (!badge) {
                badge = makeElement("span", "notif-count");
                bell.appendChild(badge);
            }

            badge.textContent = incoming.length > 9 ? "9+" : String(incoming.length);
            badge.classList.toggle("hidden", incoming.length === 0);
            bell.title = incoming.length + " pending help request(s)";
        }

        if (announce) {
            const fresh = incoming.filter((request) => !known.has(request.id));

            if (fresh.length === 1) {
                FC.toast("New help request from " + fresh[0].pwdName + ".");
            } else if (fresh.length > 1) {
                FC.toast(fresh.length + " new help requests.");
            }
        }

        known = new Set(incoming.map((request) => request.id));
    }

    onDataChange(() => update(true));
    update(false);
}

// ---------- Volunteer: requests page ----------

/**
 * FUNCTION: setupVolunteerRequests
 * PURPOSE: requests.html. Incoming requests with Accept / Decline,
 * accepted requests with "Mark completed", and a history list.
 */
function setupVolunteerRequests() {
    const incomingList = document.querySelector("#incomingList");

    if (!incomingList || !isVolunteerAccount()) {
        return;
    }

    const acceptedList = document.querySelector("#acceptedList");
    const historyList = document.querySelector("#historyList");
    const notice = document.querySelector("#notReadyNotice");

    function card(request, mode) {
        const me = FC.getUser();
        const item = makeElement("div", "req-card");

        const head = makeElement("div", "req-head");
        head.appendChild(makeElement("strong", "", request.type));
        head.appendChild(makeElement("span", "tag" + (request.urgency === "Urgent" ? " urgent" : ""), request.urgency));
        item.appendChild(head);

        item.appendChild(makeElement("small", "", request.pwdName + (request.disability ? " \u2022 " + request.disability : "") + " \u2022 " + timeAgo(request.createdAt)));

        if (request.location) {
            item.appendChild(makeElement("small", "req-where", "\uD83D\uDCCD " + request.location));
        }

        item.appendChild(makeElement("p", "", request.details));

        const actions = makeElement("div", "request-actions");

        if (mode === "incoming") {
            const decline = makeElement("button", "mini-btn", "Decline");
            decline.type = "button";
            decline.addEventListener("click", () => {
                const requests = getRequests();
                const target = requests.find((entry) => entry.id === request.id);

                if (target) {
                    target.declinedBy = (target.declinedBy || []).concat(me.id);
                    saveRequests(requests);
                    FC.toast("Request declined.");
                }
            });

            const accept = makeElement("button", "btn", "Accept");
            accept.type = "button";
            accept.addEventListener("click", () => {
                const requests = getRequests();
                const target = requests.find((entry) => entry.id === request.id);

                if (!target || target.status !== "Pending") {
                    FC.toast("This request was already taken or cancelled.", "error");
                    render();
                    return;
                }

                target.status = "Accepted";
                target.acceptedBy = me.id;
                target.acceptedByName = me.fullName;
                target.acceptedAt = new Date().toISOString();
                saveRequests(requests);
                FC.toast("Request accepted. Thank you for helping!");
            });

            actions.append(decline, accept);
        } else if (mode === "accepted") {
            actions.appendChild(makeElement("span", "tag", "Accepted " + timeAgo(request.acceptedAt)));

            const done = makeElement("button", "btn", "Mark completed");
            done.type = "button";
            done.addEventListener("click", () => {
                const requests = getRequests();
                const target = requests.find((entry) => entry.id === request.id);

                if (target) {
                    target.status = "Completed";
                    target.completedAt = new Date().toISOString();
                    saveRequests(requests);
                    FC.toast("Marked as completed. Great job!");
                }
            });
            actions.appendChild(done);
        } else {
            const label = request.acceptedBy === me.id ? request.status : "Declined";
            actions.appendChild(makeElement("span", "tag", label));
        }

        item.appendChild(actions);
        return item;
    }

    function fill(list, requests, mode, emptyMessage) {
        list.innerHTML = "";

        if (!requests.length) {
            list.appendChild(makeElement("div", "empty", emptyMessage));
            return;
        }

        requests.forEach((request) => list.appendChild(card(request, mode)));
    }

    function render() {
        const me = FC.getUser();

        if (!me) {
            return;
        }

        const all = getRequests().slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        const incoming = incomingFor(me);
        const accepted = all.filter((request) => request.acceptedBy === me.id && request.status === "Accepted");
        const history = all.filter((request) =>
            (request.acceptedBy === me.id && request.status === "Completed") ||
            (request.status !== "Accepted" && (request.declinedBy || []).includes(me.id))
        );

        if (notice) {
            notice.classList.toggle("hidden", Boolean(me.ready));
        }

        fill(incomingList, incoming, "incoming",
            me.ready ? "No pending requests right now. New ones will appear here automatically." : "You are set to Not ready, so new requests are hidden.");
        fill(acceptedList, accepted, "accepted", "You have not accepted any requests yet.");
        fill(historyList, history, "history", "Completed and declined requests will be listed here.");

        document.querySelector("[data-count=incoming]").textContent = incoming.length;
        document.querySelector("[data-count=accepted]").textContent = accepted.length;
        document.querySelector("[data-count=history]").textContent = history.length;
    }

    document.querySelectorAll("[data-tab-btn]").forEach((button) => {
        button.addEventListener("click", () => {
            document.querySelectorAll("[data-tab-btn]").forEach((other) => other.classList.toggle("active", other === button));
            document.querySelectorAll("[data-tab-panel]").forEach((panel) => {
                panel.classList.toggle("hidden", panel.dataset.tabPanel !== button.dataset.tabBtn);
            });
        });
    });

    onDataChange(render);
    render();
}

// ---------- PWD: assistance page ----------

/**
 * FUNCTION: setupAssistancePage
 * PURPOSE: assistance.html. A PWD account sends a help request that every
 * Ready volunteer receives, and follows its status here.
 */
function setupAssistancePage() {
    const form = document.querySelector("#assistanceForm");

    if (!form || !isPwdAccount()) {
        return;
    }

    const list = document.querySelector("#requestList");
    const empty = document.querySelector("#requestEmpty");
    const typeSelect = document.querySelector("#assist-type");
    const detailsInput = document.querySelector("#assist-details");
    let lastStatus = {};

    function statusText(request) {
        if (request.status === "Accepted") return "Accepted by " + request.acceptedByName;
        if (request.status === "Completed") return "Completed by " + request.acceptedByName;
        if (request.status === "Pending") return "Waiting for a volunteer";
        return request.status;
    }

    function render(announce) {
        const me = FC.getUser();

        if (!me) {
            return;
        }

        const mine = getRequests()
            .filter((request) => request.pwdId === me.id)
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        list.innerHTML = "";
        empty.classList.toggle("hidden", mine.length > 0);

        const count = readyVolunteers().length;
        document.querySelectorAll("[data-ready-count]").forEach((element) => {
            element.textContent = String(count);
        });

        mine.forEach((request) => {
            const item = makeElement("div", "request-item");
            item.appendChild(makeElement("strong", "", request.type));
            item.appendChild(makeElement("small", "", timeAgo(request.createdAt) + " \u2022 " + request.urgency + (request.location ? " \u2022 " + request.location : "")));
            item.appendChild(makeElement("p", "", request.details));

            const footer = makeElement("div", "request-actions");
            const statusTag = makeElement("span", "tag status-" + request.status.toLowerCase(), statusText(request));
            footer.appendChild(statusTag);

            if (request.status === "Pending" || request.status === "Accepted") {
                const cancel = makeElement("button", "mini-btn", "Cancel");
                cancel.type = "button";
                cancel.addEventListener("click", () => {
                    const requests = getRequests();
                    const target = requests.find((entry) => entry.id === request.id);

                    if (target) {
                        target.status = "Cancelled";
                        saveRequests(requests);
                        FC.toast("Request cancelled.");
                    }
                });
                footer.appendChild(cancel);
            }

            item.appendChild(footer);
            list.appendChild(item);

            if (announce && lastStatus[request.id] && lastStatus[request.id] !== request.status) {
                if (request.status === "Accepted") {
                    FC.toast(request.acceptedByName + " accepted your request.");
                } else if (request.status === "Completed") {
                    FC.toast("Your request was marked completed.");
                }
            }
        });

        lastStatus = {};
        mine.forEach((request) => { lastStatus[request.id] = request.status; });
    }

    // Clicking a service fills in the form.
    document.querySelectorAll("[data-assist]").forEach((card) => {
        function choose() {
            typeSelect.value = card.dataset.assist;
            document.querySelector("#requestFormCard").scrollIntoView({ behavior: "smooth", block: "start" });
            detailsInput.focus({ preventScroll: true });
        }

        card.addEventListener("click", choose);
        card.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                choose();
            }
        });
    });

    form.addEventListener("submit", (event) => {
        event.preventDefault();

        const me = FC.getUser();
        const type = typeSelect.value;
        const details = detailsInput.value.trim();

        if (!type || !details) {
            FC.toast("Please choose a type and describe what you need.", "error");
            return;
        }

        const requests = getRequests();
        requests.push({
            id: "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
            pwdId: me.id,
            pwdName: me.fullName,
            disability: shortDisability(me),
            type: type,
            urgency: form.elements.urgency.value,
            location: form.elements.location.value.trim(),
            details: details,
            status: "Pending",
            acceptedBy: null,
            acceptedByName: "",
            declinedBy: [],
            createdAt: new Date().toISOString()
        });

        if (saveRequests(requests)) {
            form.reset();
            const count = readyVolunteers().length;
            FC.toast(count
                ? "Request sent to " + count + " ready volunteer(s)."
                : "Request sent. No volunteer is ready yet, so it will wait.");
        }
    });

    onDataChange(() => render(true));
    render(false);
}


// ============================================================
// 21. VOICE ASSISTANT (for blind and low-vision PWD users)
// ============================================================
//
// What it does
//   - Reads pages, form steps, field labels, errors and messages aloud
//     (browser text-to-speech).
//   - Turns on by itself for a PWD account that has a visual disability
//     (blindness, low vision, partial sight, deaf-blind). Any PWD account
//     can switch it on or off with the Voice help button.
//   - HANDS-FREE LISTENING THAT NEVER RUNS OUT: once voice help is on it
//     keeps listening on every page. A new page only says a short summary
//     and then listens again right away, so you can go anywhere, any
//     number of times: "assistance", "profile", "dashboard"...
//   - Understands natural sentences ("I want to go to my profile").
//   - Voice settings: change the voice (girl, woman, boy, man, kid, robot,
//     or any voice installed on the device), speed, pitch, how much is read
//     when a page opens, and the listening language. You can also say
//     "girl voice", "kid voice", "faster", "higher"...
//   - Can create a whole help request by voice (assistance page).
//   - A text box in the voice bar lets anyone type the same commands.
//
// Keys:  F2 or Alt+R read the whole page   |  Escape or Alt+S stop talking
//        F4 or Alt+M listening on/off      |  F8 or Alt+V voice help on/off
//        F9 or Alt+H list the commands     |  F10 or Alt+G voice settings
//
// Speech recognition needs Chrome, Edge or Safari, a microphone, an internet
// connection (the browser sends the audio to its speech service), and the
// site opened as http://localhost or https. The kind of voices on offer
// (and whether there is a child-like voice) depends on the device, so
// "kid" is made by raising the pitch of a voice that is installed.

// Disability choices that turn the assistant on automatically.
const BLIND_DISABILITIES = [
    "total blindness",
    "low vision",
    "partial sight / loss of visual field",
    "deaf-blind",
    "visual disability"
];

function isBlindDisability(name) {
    const value = String(name || "").trim().toLowerCase();
    return BLIND_DISABILITIES.includes(value) || /^other:.*\b(blind|low vision)\b/.test(value);
}

// True when this account should get voice help by default.
function needsVoiceAssist(user) {
    if (!user || user.type !== "PWD") {
        return false;
    }

    if (typeof user.voiceAssist === "boolean") {
        return user.voiceAssist;
    }

    const list = Array.isArray(user.disabilities) && user.disabilities.length
        ? user.disabilities
        : String(user.disability || "").split(",");

    return list.some(isBlindDisability);
}

function pause(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

// Edit distance between two words (used to forgive mis-heard words).
function wordDistance(a, b) {
    const row = Array.from({ length: b.length + 1 }, (_, i) => i);

    for (let i = 1; i <= a.length; i++) {
        let previous = row[0];
        row[0] = i;

        for (let j = 1; j <= b.length; j++) {
            const current = row[j];
            row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
            previous = current;
        }
    }

    return row[b.length];
}

// Words that open each page. Several spellings and nearby words are listed
// because speech recognition often hears "assistants" or "scholar ship".
const VOICE_PAGES = [
    { page: "assistance.html", name: "assistance", words: ["assistance", "assistants", "assistant", "assist", "assistence", "tulong", "tulungan", "katulong"], pwdOnly: true },
    { page: "scholarship.html", name: "scholarships", words: ["scholarship", "scholarships", "scholar", "scholars", "grant", "grants", "iskolarsip"] },
    { page: "opportunities.html", name: "opportunities", words: ["opportunity", "opportunities", "opportunist", "training", "internship", "internships", "jobs", "oportunidad"] },
    { page: "profile.html", name: "your profile", words: ["profile", "profiles", "profil", "account", "information"] },
    { page: "settings.html", name: "settings", words: ["settings", "setting", "preferences", "theme", "colors", "color"] },
    { page: "dashboard", name: "your dashboard", words: ["dashboard", "dashboards", "dash", "home", "homepage", "main", "menu", "tahanan"] }
];

// Voice styles. "kid" and "girl" raise the pitch of a female voice;
// the exact sound depends on the voices installed on the device.
const VOICE_STYLES = {
    default: { label: "Default voice", gender: "", pitch: 1, rate: 1 },
    woman: { label: "Woman", gender: "female", pitch: 1, rate: 1 },
    girl: { label: "Girl", gender: "female", pitch: 1.35, rate: 1.05 },
    kid: { label: "Kid (small child)", gender: "female", pitch: 1.9, rate: 1.12 },
    man: { label: "Man", gender: "male", pitch: 1, rate: 1 },
    boy: { label: "Boy", gender: "male", pitch: 1.4, rate: 1.05 },
    robot: { label: "Robot", gender: "", pitch: 0.45, rate: 0.9 }
};

const FEMALE_VOICE = /(zira|hazel|susan|aria|jenny|sara|samantha|victoria|karen|moira|tessa|fiona|catherine|heera|veena|female|woman|girl|libby|sonia|natasha|emma|olivia|amy|salli|joanna|kendra|kimberly|ivy|google us english|google uk english female|microsoft (eva|linda|catherine|heather))/i;
const MALE_VOICE = /(david|mark|guy|james|george|daniel|alex|fred|ryan|richard|brian|joey|justin|matthew|eric|christopher|davis|male|man\b|boy|google uk english male|microsoft (ravi|sean|rishi))/i;

const FCVoice = {
    supported: "speechSynthesis" in window && "SpeechSynthesisUtterance" in window,
    recognition: window.SpeechRecognition || window.webkitSpeechRecognition || null,
    enabled: false,
    // ----- voice settings (saved in the account) -----
    style: "default",
    voiceName: "",
    rate: 1,
    pitch: 1,
    autoRead: "brief",       // brief | full | off  (what is read when a page opens)
    lang: "en-PH",           // listening language
    listenPref: true,        // hands-free listening wanted
    // ----- state -----
    spoken: false,
    mounted: false,
    listening: false,
    sessionOn: false,        // hands-free listening loop is running
    starting: false,
    fatal: false,            // microphone problem that retrying cannot fix
    busy: false,             // true while a spoken question is being asked
    talking: 0,              // how many things are being said right now
    current: null,           // recognizer that is running right now
    lastAlert: 0,
    ui: {},

    // ---------- speaking ----------

    clean(text) {
        return String(text || "")
            .replace(/[\u{1F300}-\u{1FAFF}\u2190-\u21FF\u2300-\u23FF\u25A0-\u25FF\u2600-\u27BF\u2B00-\u2BFF]/gu, " ")
            .replace(/&/g, " and ")
            .replace(/\s+/g, " ")
            .trim();
    },

    // Split long text into short sentences (browsers cut off long speech).
    chunks(text) {
        const pieces = String(text).split(/(?<=[.!?:;])\s+|\n+/).map((piece) => piece.trim()).filter(Boolean);
        const out = [];

        pieces.forEach((piece) => {
            const last = out[out.length - 1];

            if (last && last.length + piece.length < 160) {
                out[out.length - 1] = last + " " + piece;
            } else {
                out.push(piece);
            }
        });

        return out;
    },

    // ----- choosing the voice -----

    voices() {
        return window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
    },

    genderOf(voice) {
        if (FEMALE_VOICE.test(voice.name)) return "female";
        if (MALE_VOICE.test(voice.name)) return "male";
        return "";
    },

    // The installed voice that best fits the chosen style.
    chooseVoice() {
        const all = FCVoice.voices();

        if (!all.length) {
            return null;
        }

        if (FCVoice.voiceName) {
            const exact = all.find((voice) => voice.name === FCVoice.voiceName);

            if (exact) {
                return exact;
            }
        }

        const english = all.filter((voice) => /^en/i.test(voice.lang));
        let pool = english.length ? english : all;
        const preset = VOICE_STYLES[FCVoice.style] || VOICE_STYLES.default;

        // Online voices (such as "Google ...") ignore the pitch, so styles that
        // change the pitch (girl, kid, boy, robot) use a voice stored on the device.
        if (preset.pitch !== 1) {
            const local = pool.filter((voice) => voice.localService !== false);

            if (local.length) {
                pool = local;
            }
        }

        const wanted = preset.gender;
        const byGender = wanted ? pool.find((voice) => FCVoice.genderOf(voice) === wanted) : null;

        return byGender
            || pool.find((voice) => /^en[-_]PH/i.test(voice.lang))
            || pool.find((voice) => /^en[-_]US/i.test(voice.lang))
            || pool[0];
    },

    // Browsers load their list of voices a moment AFTER a page opens, so the
    // first words on a new page used to be spoken in the default voice.
    // This waits (once) until the voices are there.
    voicesReady() {
        if (!FCVoice.supported || FCVoice.voices().length || FCVoice.voicesChecked) {
            return Promise.resolve();
        }

        if (!FCVoice.voicesWait) {
            FCVoice.voicesWait = new Promise((resolve) => {
                const done = () => {
                    FCVoice.voicesChecked = true;
                    resolve();
                };

                if (typeof window.speechSynthesis.addEventListener === "function") {
                    window.speechSynthesis.addEventListener("voiceschanged", done, { once: true });
                }

                setTimeout(done, 1500);
            });
        }

        return FCVoice.voicesWait;
    },

    // Speak text. Resolves when it has been spoken (or after a safety time,
    // because some browsers never report that speech has ended).
    say(text, options) {
        const settings = Object.assign({ interrupt: true, force: false }, options);

        if (!FCVoice.supported || (!FCVoice.enabled && !settings.force)) {
            return Promise.resolve();
        }

        // The microphone would hear the speaker, so stop listening first.
        FCVoice.abortListening();
        FCVoice.talking += 1;

        return FCVoice.voicesReady()
            .then(() => FCVoice.speakNow(text, settings))
            .then(() => { FCVoice.talking = Math.max(0, FCVoice.talking - 1); });
    },

    speakNow(text, settings) {
        const parts = FCVoice.chunks(FCVoice.clean(text));

        if (!parts.length) {
            return Promise.resolve();
        }

        if (settings.interrupt) {
            window.speechSynthesis.cancel();
        }

        FCVoice.lastAlert = Date.now();
        const characters = parts.join(" ").length;
        const voice = FCVoice.chooseVoice();

        return new Promise((resolve) => {
            let done = false;
            const finish = () => {
                if (!done) {
                    done = true;
                    clearTimeout(safety);
                    resolve();
                }
            };
            const safety = setTimeout(finish, 2500 + (characters * 85) / FCVoice.rate);

            parts.forEach((part, index) => {
                const utterance = new SpeechSynthesisUtterance(part);
                utterance.rate = FCVoice.rate;
                utterance.pitch = FCVoice.pitch;
                utterance.lang = "en-US";

                if (voice) {
                    utterance.voice = voice;
                    utterance.lang = voice.lang;
                }

                utterance.onstart = () => {
                    FCVoice.spoken = true;

                    // Clear only the "press any key" reminder, never an error or what was heard.
                    const shown = FCVoice.ui.status ? FCVoice.ui.status.textContent : "";

                    if (/^(Press any key|Voice help is on)/.test(shown)) {
                        FCVoice.setHint("");
                    }
                };

                utterance.onerror = (event) => {
                    if (event.error === "not-allowed") {
                        FCVoice.spoken = false;
                        FCVoice.setHint("Press any key or tap the page to start voice help.");
                        finish();
                    } else if (index === parts.length - 1) {
                        finish();
                    }
                };

                utterance.onend = () => {
                    if (index === parts.length - 1) {
                        finish();
                    }
                };

                window.speechSynthesis.speak(utterance);
            });
        });
    },

    stop() {
        if (FCVoice.supported) {
            window.speechSynthesis.cancel();
        }
    },

    // Wait until the assistant has finished talking.
    async quiet() {
        let waited = 0;

        while (FCVoice.talking > 0 && waited < 30000) {
            await pause(120);
            waited += 120;
        }

        await pause(300);
    },

    // A short tone so a blind person knows when to start speaking.
    beep(frequency, length) {
        try {
            const Context = window.AudioContext || window.webkitAudioContext;

            if (!Context) {
                return;
            }

            FCVoice.audio = FCVoice.audio || new Context();

            if (FCVoice.audio.state === "suspended") {
                FCVoice.audio.resume();
            }

            const oscillator = FCVoice.audio.createOscillator();
            const gain = FCVoice.audio.createGain();
            oscillator.frequency.value = frequency;
            gain.gain.value = 0.07;
            oscillator.connect(gain);
            gain.connect(FCVoice.audio.destination);
            oscillator.start();
            oscillator.stop(FCVoice.audio.currentTime + length / 1000);
        } catch (error) {
            // no audio available
        }
    },

    // ---------- reading the page ----------

    skipSelector: "script, style, svg, video, canvas, select, textarea, input, .wizard-steps, .voice-bar, .voice-panel, .toast, [data-voice-skip]",

    collect(node, out) {
        if (node.nodeType === 3) {
            const text = node.textContent.replace(/\s+/g, " ").trim();

            if (text) {
                out.push(text);
            }
            return;
        }

        if (node.nodeType !== 1 || node.matches(FCVoice.skipSelector) || node.getAttribute("aria-hidden") === "true") {
            return;
        }

        const style = getComputedStyle(node);

        if (style.display === "none" || style.visibility === "hidden") {
            return;
        }

        const block = style.display !== "inline" && style.display !== "inline-block";
        node.childNodes.forEach((child) => FCVoice.collect(child, out));

        if (block) {
            out.push("\n");
        }
    },

    collectStep(element) {
        const out = [];
        FCVoice.collect(element, out);
        return out.join(" ").replace(/ ?\n ?/g, "\n").replace(/\n{2,}/g, "\n").trim();
    },

    pageBody() {
        const root = document.querySelector(".content")
            || document.querySelector(".auth-box")
            || document.querySelector("main")
            || document.body;

        return FCVoice.collectStep(root);
    },

    pageTitle() {
        return document.title.replace(/\s*\|\s*FairChance\s*$/i, "").trim();
    },

    // A short summary: the page name and its first sentence.
    briefText() {
        const intro = document.querySelector(".content > .muted, .content .page-row .muted, .auth-description, .step-desc, .content > p");
        let sentence = intro ? FCVoice.clean(intro.innerText).split(/(?<=[.!?])\s/)[0] : "";

        if (sentence.length > 150) {
            sentence = sentence.slice(0, 147) + "...";
        }

        const ready = document.querySelector("[data-ready-count]");
        const extra = ready ? ready.textContent + " volunteers are ready now. " : "";

        return FCVoice.pageTitle() + " page. " + sentence + " " + extra;
    },

    // Said once per browser tab, the first time voice help starts.
    keyHelp() {
        return "I am listening for your voice. Just say where you want to go, for example assistance, profile, or scholarships. "
            + "Say help to hear everything you can say, or read page to hear this page.";
    },

    /**
     * Announce the page. mode "full" reads everything (when asked), "brief"
     * says a short summary and then listens, "off" says only the page name.
     */
    announcePage(greet, mode) {
        const user = FC.getUser();
        const how = mode || FCVoice.autoRead;
        const lead = [];
        let greeted = false;

        try {
            greeted = sessionStorage.getItem("fc_voice_greeted") === "1";
        } catch (error) {
            greeted = false;
        }

        if (greet && !greeted) {
            lead.push((user && user.firstName ? "Hello " + user.firstName + ". " : "Hello. ") + "Voice help is on.");
        }

        if (how === "full") {
            lead.push(FCVoice.pageTitle() + " page.");
            lead.push(FCVoice.pageBody());
        } else if (how === "off") {
            lead.push(FCVoice.pageTitle() + " page.");
        } else {
            lead.push(FCVoice.briefText());
        }

        try {
            if (greet && !greeted) {
                sessionStorage.setItem("fc_voice_greeted", "1");
                lead.push(FCVoice.keyHelp());
            }
        } catch (error) {
            // storage not available
        }

        return FCVoice.say(lead.filter(Boolean).join("\n"));
    },

    // What the person just focused, spoken like a screen reader would.
    describe(element) {
        const tag = element.tagName.toLowerCase();
        const type = (element.getAttribute("type") || "").toLowerCase();
        const own = element.getAttribute("aria-label");
        const copy = element.cloneNode(true);
        copy.querySelectorAll(".brand-mark, .side-icon, [aria-hidden=true]").forEach((node) => node.remove());
        const visible = (element.labels && element.labels[0] && element.labels[0].innerText)
            || (element.closest("label") && element.closest("label").innerText)
            || own
            || copy.textContent
            || element.getAttribute("placeholder")
            || element.title
            || element.name
            || "";
        const name = FCVoice.clean(own || visible);
        let role = "";

        if (tag === "a") {
            role = "link";
        } else if (tag === "button" || type === "submit" || type === "button" || element.getAttribute("role") === "button") {
            role = "button";
        } else if (tag === "select") {
            const option = element.options[element.selectedIndex];
            role = "drop down list, " + (option && option.value ? "selected " + option.text.trim() : "nothing selected") + ". Use the arrow keys to choose";
        } else if (tag === "textarea") {
            role = "text area" + (element.required ? ", required" : "") + (element.value ? "" : ", empty");
        } else if (type === "checkbox") {
            role = "check box, " + (element.checked ? "checked" : "not checked");
        } else if (type === "radio") {
            role = "radio button, " + (element.checked ? "selected" : "not selected");
        } else if (type === "range") {
            role = "slider, " + element.value;
        } else if (tag === "input") {
            role = (type === "password" ? "password field" : "edit field") + (element.required ? ", required" : "") + (element.value || type === "password" ? "" : ", empty");

            if (type === "number") {
                role += ", number";
            }
        }

        return [name, role].filter(Boolean).join(", ");
    },

    // ---------- saving settings ----------

    settingsObject() {
        return {
            style: FCVoice.style,
            voiceName: FCVoice.voiceName,
            rate: FCVoice.rate,
            pitch: FCVoice.pitch,
            autoRead: FCVoice.autoRead,
            lang: FCVoice.lang
        };
    },

    persist() {
        const user = FC.getUser();

        if (user && user.type === "PWD") {
            user.voiceAssist = FCVoice.enabled;
            user.voiceListen = FCVoice.listenPref;
            user.voiceSettings = FCVoice.settingsObject();
            user.voiceRate = FCVoice.rate;
            FC.setUser(user);
        } else {
            try {
                sessionStorage.setItem("fc_voice", FCVoice.enabled ? "1" : "0");
                sessionStorage.setItem("fc_voice_settings", JSON.stringify(Object.assign({ listen: FCVoice.listenPref }, FCVoice.settingsObject())));
            } catch (error) {
                console.error(error);
            }
        }
    },

    loadSettings(saved) {
        if (!saved) {
            return;
        }

        FCVoice.style = VOICE_STYLES[saved.style] ? saved.style : "default";
        FCVoice.voiceName = saved.voiceName || "";
        FCVoice.rate = typeof saved.rate === "number" ? saved.rate : FCVoice.rate;
        FCVoice.pitch = typeof saved.pitch === "number" ? saved.pitch : FCVoice.pitch;
        FCVoice.autoRead = ["brief", "full", "off"].includes(saved.autoRead) ? saved.autoRead : "brief";
        FCVoice.lang = saved.lang || FCVoice.lang;
    },

    // Pick a style such as "girl" or "kid" (sets the pitch and speed too).
    async setStyle(style, announce) {
        const preset = VOICE_STYLES[style] || VOICE_STYLES.default;
        await FCVoice.voicesReady();
        FCVoice.style = VOICE_STYLES[style] ? style : "default";
        FCVoice.voiceName = "";
        FCVoice.pitch = preset.pitch;
        FCVoice.rate = preset.rate;

        // Remember the exact voice, so every page uses the same one.
        const chosen = FCVoice.chooseVoice();
        FCVoice.voiceName = chosen && FCVoice.style !== "default" ? chosen.name : "";

        FCVoice.persist();
        FCVoice.paintPanel();

        if (announce) {
            await FCVoice.say("Okay, this is my " + preset.label.toLowerCase().replace(/ \(.*\)/, "") + " voice. Is this good?", { force: true });
        }
    },

    setRate(value) {
        FCVoice.rate = Math.min(1.8, Math.max(0.6, Math.round(value * 10) / 10));
        FCVoice.persist();
        FCVoice.paintPanel();
        FCVoice.say("Speaking speed " + FCVoice.rate + ".");
    },

    setPitch(value) {
        FCVoice.pitch = Math.min(2, Math.max(0.4, Math.round(value * 10) / 10));
        FCVoice.style = FCVoice.style === "default" ? "default" : "custom";
        FCVoice.persist();
        FCVoice.paintPanel();
        FCVoice.say("This is my voice pitch " + FCVoice.pitch + ".");
    },

    // ---------- on / off ----------

    enable(message) {
        FCVoice.enabled = true;
        FCVoice.fatal = false;
        FCVoice.persist();
        FCVoice.paint();
        document.body.classList.add("has-voice");

        if (message) {
            FCVoice.say(message);
        }

        if (FCVoice.listenPref) {
            FCVoice.startSession(false);
        }
    },

    disable() {
        FCVoice.say("Voice help is off. Press F8 to turn it back on.");
        FCVoice.stopSession();
        FCVoice.enabled = false;
        FCVoice.persist();
        FCVoice.paint();
    },

    // ---------- widget ----------

    setHint(message) {
        if (FCVoice.ui.status) {
            FCVoice.ui.status.textContent = message || "";
        }
    },

    paint() {
        const ui = FCVoice.ui;

        if (!ui.bar) {
            return;
        }

        ui.toggle.setAttribute("aria-pressed", String(FCVoice.enabled));
        ui.toggle.textContent = FCVoice.enabled ? "\uD83D\uDD0A Voice help: ON" : "\uD83D\uDD07 Voice help: OFF";
        ui.tools.classList.toggle("hidden", !FCVoice.enabled);
        ui.bar.classList.toggle("on", FCVoice.enabled);
        ui.mic.classList.toggle("listening", FCVoice.listening);
        ui.mic.setAttribute("aria-pressed", String(FCVoice.sessionOn));
        ui.mic.textContent = FCVoice.listening
            ? "\uD83C\uDFA4 Listening..."
            : (FCVoice.sessionOn ? "\uD83C\uDFA4 Hands-free: ON" : "\uD83C\uDFA4 Hands-free: OFF");
    },

    mount() {
        if (FCVoice.mounted) {
            return;
        }

        FCVoice.mounted = true;
        const bar = makeElement("div", "voice-bar");
        bar.setAttribute("role", "region");
        bar.setAttribute("aria-label", "Voice assistant");

        const button = (text, label, handler) => {
            const element = makeElement("button", "", text);
            element.type = "button";
            element.setAttribute("aria-label", label || text);
            element.addEventListener("click", handler);
            return element;
        };

        const toggle = button("", "Voice help. Press to turn on or off", () => {
            if (FCVoice.enabled) {
                FCVoice.disable();
            } else {
                FCVoice.enable("Voice help is on.");
                setTimeout(() => FCVoice.announcePage(false), 900);
            }
        });
        toggle.classList.add("voice-main");

        const tools = makeElement("span", "voice-tools hidden");
        const mic = button("", "Hands-free listening. Press to turn on or off", () => FCVoice.toggleSession());
        mic.classList.add("voice-mic");

        // Type a command instead of saying it.
        const form = makeElement("form", "voice-type");
        const input = document.createElement("input");
        input.type = "text";
        input.placeholder = "Type a command, e.g. profile";
        input.setAttribute("aria-label", "Type a voice command");
        input.autocomplete = "off";
        form.appendChild(input);
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            const value = input.value.trim();
            input.value = "";

            if (value) {
                FCVoice.setHint("Typed: \u201C" + value + "\u201D");
                FCVoice.handleSpeech([value], true);
            }
        });

        tools.append(
            button("Read page", "Read this whole page aloud", () => FCVoice.announcePage(false, "full")),
            button("Stop", "Stop talking", () => FCVoice.stop()),
            mic,
            button("\u2699 Voice settings", "Open voice settings", () => FCVoice.togglePanel()),
            button("Commands", "List the voice commands", () => FCVoice.say(FCVoice.commandHelp())),
            form
        );

        const status = makeElement("span", "voice-status");
        status.setAttribute("aria-live", "polite");
        bar.append(toggle, tools, status);
        document.body.appendChild(bar);

        FCVoice.ui = { bar, toggle, tools, mic, status, input };
        FCVoice.buildPanel();
        FCVoice.paint();
    },

    // ---------- voice settings panel ----------

    buildPanel() {
        const panel = makeElement("div", "voice-panel hidden");
        panel.setAttribute("role", "dialog");
        panel.setAttribute("aria-label", "Voice settings");

        const field = (label, control) => {
            const wrap = makeElement("label", "voice-field");
            wrap.appendChild(makeElement("span", "", label));
            wrap.appendChild(control);
            return wrap;
        };
        const select = (key, options) => {
            const element = document.createElement("select");
            element.dataset.vs = key;
            options.forEach(([value, text]) => {
                const option = document.createElement("option");
                option.value = value;
                option.textContent = text;
                element.appendChild(option);
            });
            return element;
        };
        const range = (key, min, max, step) => {
            const element = document.createElement("input");
            element.type = "range";
            element.min = min;
            element.max = max;
            element.step = step;
            element.dataset.vs = key;
            return element;
        };

        const header = makeElement("div", "voice-panel-head");
        header.appendChild(makeElement("strong", "", "Voice settings"));
        const close = makeElement("button", "", "Close");
        close.type = "button";
        close.addEventListener("click", () => FCVoice.togglePanel(false));
        header.appendChild(close);

        const style = select("style", Object.keys(VOICE_STYLES).map((key) => [key, VOICE_STYLES[key].label]).concat([["custom", "Custom"]]));
        const voice = select("voiceName", [["", "Automatic"]]);
        const rate = range("rate", 0.6, 1.8, 0.1);
        const pitch = range("pitch", 0.4, 2, 0.1);
        const auto = select("autoRead", [["brief", "A short summary"], ["full", "The whole page"], ["off", "Only the page name"]]);
        const lang = select("lang", [["en-PH", "English (Philippines)"], ["en-US", "English (United States)"], ["en-GB", "English (United Kingdom)"], ["fil-PH", "Filipino"]]);
        const listen = document.createElement("input");
        listen.type = "checkbox";
        listen.dataset.vs = "listen";
        const listenRow = makeElement("label", "voice-check");
        listenRow.append(listen, makeElement("span", "", "Hands-free listening"));

        const test = makeElement("button", "", "Test voice");
        test.type = "button";
        test.addEventListener("click", () => FCVoice.say("Hello! This is how I sound. I can help you go to any page.", { force: true }));
        const actions = makeElement("div", "voice-panel-actions");
        actions.appendChild(test);

        panel.append(header,
            field("Voice style", style),
            field("Voice on this device", voice),
            field("Speed", rate),
            field("Pitch (higher is a smaller voice)", pitch),
            field("When a page opens, read", auto),
            field("Listening language", lang),
            listenRow, actions);

        panel.addEventListener("change", (event) => {
            const key = event.target.dataset.vs;

            if (!key) return;

            if (key === "style") {
                FCVoice.setStyle(event.target.value, true);
            } else if (key === "voiceName") {
                FCVoice.voiceName = event.target.value;
                FCVoice.persist();
                FCVoice.say("This is the voice you chose.", { force: true });
            } else if (key === "rate") {
                FCVoice.rate = Number(event.target.value);
                FCVoice.persist();
                FCVoice.say("This is my speed.", { force: true });
            } else if (key === "pitch") {
                FCVoice.pitch = Number(event.target.value);
                FCVoice.style = "custom";
                FCVoice.persist();
                FCVoice.paintPanel();
                FCVoice.say("This is my pitch.", { force: true });
            } else if (key === "autoRead") {
                FCVoice.autoRead = event.target.value;
                FCVoice.persist();
            } else if (key === "lang") {
                FCVoice.lang = event.target.value;
                FCVoice.persist();
                FCVoice.abortListening();
            } else if (key === "listen") {
                if (event.target.checked !== FCVoice.sessionOn) {
                    FCVoice.toggleSession();
                }
            }
        });

        panel.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
                FCVoice.togglePanel(false);
                event.stopPropagation();
            }
        });

        document.body.appendChild(panel);
        FCVoice.ui.panel = panel;
        FCVoice.ui.panelControls = { voice };

        // The list of installed voices arrives a moment after the page loads.
        if (FCVoice.supported && "onvoiceschanged" in window.speechSynthesis) {
            window.speechSynthesis.onvoiceschanged = () => FCVoice.paintPanel();
        }
    },

    paintPanel() {
        const panel = FCVoice.ui.panel;

        if (!panel) {
            return;
        }

        const select = panel.querySelector("[data-vs=voiceName]");
        const have = [...select.options].map((option) => option.value).join("|");
        const voices = FCVoice.voices();
        const wanted = [""].concat(voices.map((voice) => voice.name)).join("|");

        if (have !== wanted) {
            select.innerHTML = "";
            [["", "Automatic (best match for the style)"]].concat(voices.map((voice) => [voice.name, voice.name + " (" + voice.lang + ")"])).forEach(([value, text]) => {
                const option = document.createElement("option");
                option.value = value;
                option.textContent = text;
                select.appendChild(option);
            });
        }

        panel.querySelector("[data-vs=style]").value = FCVoice.style;
        select.value = FCVoice.voiceName;
        panel.querySelector("[data-vs=rate]").value = FCVoice.rate;
        panel.querySelector("[data-vs=pitch]").value = FCVoice.pitch;
        panel.querySelector("[data-vs=autoRead]").value = FCVoice.autoRead;
        panel.querySelector("[data-vs=lang]").value = FCVoice.lang;
        panel.querySelector("[data-vs=listen]").checked = FCVoice.sessionOn || FCVoice.listenPref;
    },

    togglePanel(open) {
        const panel = FCVoice.ui.panel;

        if (!panel) {
            return;
        }

        const show = typeof open === "boolean" ? open : panel.classList.contains("hidden");
        panel.classList.toggle("hidden", !show);
        FCVoice.paintPanel();

        if (show) {
            panel.querySelector("select").focus();
        }
    },

    // ---------- listening ----------

    micMessage(code) {
        const messages = {
            "unsupported": "This browser cannot hear voice commands. Please use Chrome, Edge, or Safari. You can type a command in the box instead.",
            "insecure": "Voice commands only work when the site is opened as http://localhost or with https. Please open it as http://localhost and try again.",
            "not-allowed": "The microphone is blocked. Click the lock icon next to the web address, allow the microphone, then reload the page.",
            "service-not-allowed": "The microphone is blocked. Click the lock icon next to the web address, allow the microphone, then reload the page.",
            "audio-capture": "No microphone was found, or another program is using it. Check the microphone and I will keep trying.",
            "network": "Voice commands need an internet connection, because the browser sends your voice to its speech service. I will keep trying.",
            "too-quick": "The microphone keeps stopping. Close other programs that use the microphone and reload the page."
        };

        return messages[code] || "The microphone stopped with the error " + code + ". I will try again.";
    },

    // Checks (without asking for permission) that listening can work.
    async micProblem() {
        if (!FCVoice.recognition) {
            return "unsupported";
        }

        if (window.isSecureContext === false) {
            return "insecure";
        }

        try {
            if (navigator.permissions && navigator.permissions.query) {
                const status = await navigator.permissions.query({ name: "microphone" });

                if (status.state === "denied") {
                    return "not-allowed";
                }
            }
        } catch (error) {
            // this browser cannot tell; try listening anyway
        }

        return "";
    },

    abortListening() {
        if (FCVoice.current) {
            try {
                FCVoice.current.abort();
            } catch (error) {
                // nothing to stop
            }
        }
    },

    // Listen once. Returns {texts:[...]} (best guess first) or {error}.
    listenOnce(timeout) {
        return new Promise((resolve) => {
            if (!FCVoice.recognition) {
                resolve({ error: "unsupported" });
                return;
            }

            const recognizer = new FCVoice.recognition();
            let finished = false;
            let timer = null;
            recognizer.lang = FCVoice.lang;
            recognizer.continuous = false;
            recognizer.interimResults = false;
            recognizer.maxAlternatives = 5;
            FCVoice.current = recognizer;

            const finish = (result) => {
                if (finished) return;
                finished = true;
                clearTimeout(timer);
                FCVoice.current = null;

                try {
                    recognizer.abort();
                } catch (error) {
                    // already stopped
                }

                FCVoice.listening = false;
                FCVoice.paint();

                // Give the browser a moment to release the microphone.
                setTimeout(() => resolve(result), 250);
            };

            recognizer.onstart = () => {
                FCVoice.listening = true;
                FCVoice.paint();
                FCVoice.setHint("Listening... speak now.");
            };

            recognizer.onresult = (event) => {
                const last = event.results[event.results.length - 1];
                const texts = [];

                for (let i = 0; i < last.length; i++) {
                    texts.push(String(last[i].transcript).toLowerCase().trim());
                }

                finish({ texts: texts, text: texts[0] });
            };

            recognizer.onerror = (event) => finish({ error: event.error });
            recognizer.onend = () => finish({ error: "no-speech" });
            timer = setTimeout(() => finish({ error: "no-speech" }), timeout || 12000);

            FCVoice.listening = true;
            FCVoice.paint();

            try {
                recognizer.start();
            } catch (error) {
                finish({ error: "unavailable" });
            }
        });
    },

    // Ask a question out loud and wait for the spoken answer.
    async ask(question, tries) {
        let prompt = question;

        for (let attempt = 0; attempt < (tries || 2); attempt++) {
            await FCVoice.say(prompt);
            await FCVoice.quiet();
            FCVoice.beep(880, 90);
            const result = await FCVoice.listenOnce(11000);

            if (result.texts && result.texts.length) {
                FCVoice.setHint("Heard: \u201C" + result.text + "\u201D");
                return result;
            }

            if (result.error && result.error !== "no-speech" && result.error !== "aborted") {
                await FCVoice.say(FCVoice.micMessage(result.error));
                return null;
            }

            prompt = "I did not hear you. " + question;
        }

        return { texts: [""], text: "" };
    },

    // ---------- hands-free session ----------

    toggleSession() {
        if (FCVoice.sessionOn || FCVoice.starting) {
            FCVoice.stopSession();
            FCVoice.listenPref = false;
            FCVoice.persist();
            FCVoice.paintPanel();
            FCVoice.say("Hands-free listening is off. Press F4 to turn it on.", { force: true });
        } else {
            FCVoice.listenPref = true;
            FCVoice.fatal = false;
            FCVoice.persist();

            if (!FCVoice.enabled) {
                FCVoice.enable();
            } else {
                FCVoice.startSession(true);
            }
        }
    },

    stopSession() {
        FCVoice.sessionOn = false;
        FCVoice.abortListening();
        FCVoice.paint();
        FCVoice.setHint("");
    },

    // The listening loop. It keeps going until voice help is turned off,
    // and it recovers from errors by itself, so it never "runs out".
    async startSession(announce) {
        if (FCVoice.sessionOn || FCVoice.starting) {
            return;
        }

        FCVoice.starting = true;
        const problem = await FCVoice.micProblem();
        FCVoice.starting = false;

        if (problem) {
            FCVoice.fatal = problem !== "network";
            FCVoice.setHint(FCVoice.micMessage(problem));
            FCVoice.say(FCVoice.micMessage(problem));
            return;
        }

        if (FCVoice.sessionOn || !FCVoice.enabled) {
            return;
        }

        FCVoice.sessionOn = true;
        FCVoice.paint();
        FCVoice.paintPanel();

        if (announce) {
            await FCVoice.say("I am listening. Say where you want to go, for example assistance or profile, or say help.");
        }

        let quickStops = 0;
        let failures = 0;

        try {
            while (FCVoice.sessionOn) {
                if (FCVoice.busy) {
                    await pause(250);
                    continue;
                }

                await FCVoice.quiet();

                if (!FCVoice.sessionOn || FCVoice.busy) {
                    continue;
                }

                const began = Date.now();
                const result = await FCVoice.listenOnce(12000);

                if (!FCVoice.sessionOn) {
                    break;
                }

                if (result.error === "aborted") {
                    continue;
                }

                if (result.error === "language-not-supported" && FCVoice.lang !== "en-US") {
                    FCVoice.lang = "en-US";
                    FCVoice.persist();
                    continue;
                }

                if (result.error === "no-speech") {
                    // Chrome ends the listening when nobody speaks; just listen again.
                    quickStops = Date.now() - began < 600 ? quickStops + 1 : 0;

                    if (quickStops >= 6) {
                        await pause(2000);
                        quickStops = 0;
                    }

                    failures = 0;
                    continue;
                }

                if (result.error) {
                    // A blocked microphone cannot be fixed by retrying.
                    if (["not-allowed", "service-not-allowed", "unsupported"].includes(result.error)) {
                        FCVoice.fatal = true;
                        FCVoice.setHint(FCVoice.micMessage(result.error));
                        await FCVoice.say(FCVoice.micMessage(result.error));
                        break;
                    }

                    // Anything else (network, busy microphone...) is retried.
                    failures += 1;
                    FCVoice.setHint(FCVoice.micMessage(result.error));

                    if (failures === 1) {
                        FCVoice.say(FCVoice.micMessage(result.error));
                    }

                    await pause(Math.min(1500 * failures, 8000));
                    continue;
                }

                failures = 0;
                quickStops = 0;
                FCVoice.setHint("Heard: \u201C" + result.text + "\u201D");
                FCVoice.beep(660, 60);

                try {
                    if ((await FCVoice.handleSpeech(result.texts, false)) === "end") {
                        break;
                    }
                } catch (error) {
                    console.error("Voice command failed:", error);
                }
            }
        } finally {
            FCVoice.sessionOn = false;
            FCVoice.paint();
            FCVoice.paintPanel();
        }
    },

    // ---------- understanding what was said ----------

    commandHelp() {
        return "You can just say a page: assistance, profile, scholarships, opportunities, settings, or dashboard. "
            + "You can also say: read the page. Stop. Request help. Log out. Next. Back. Open camera. Take photo. Retake. "
            + "To change my voice say: girl voice, kid voice, boy voice, man voice, woman voice, robot voice, or normal voice. "
            + "Say faster, slower, higher, or lower. Say voice settings to open the settings. "
            + "Say voice off, or stop listening, when you are done. "
            + "I understand whole sentences too, like: I want to go to my profile.";
    },

    // Which voice style a sentence asks for, if any.
    styleFrom(raw) {
        if (!/\b(voice|sound|speak|talk|speaking|talking)\b/.test(raw)) {
            return "";
        }

        if (/\b(kid|child|children|little|small|baby|toddler)\b/.test(raw)) return "kid";
        if (/\bboy\b/.test(raw)) return "boy";
        if (/\bgirl\b/.test(raw)) return "girl";
        if (/\b(woman|lady|female|mother|mom|madam)\b/.test(raw)) return "woman";
        if (/\b(man|male|guy|father|dad|gentleman)\b/.test(raw)) return "man";
        if (/\brobot\b/.test(raw)) return "robot";
        if (/\b(normal|default|regular|original|usual|reset)\b/.test(raw)) return "default";

        return "";
    },

    // Turns spoken words into an action (or null).
    interpret(spoken) {
        const raw = String(spoken).toLowerCase().replace(/[^a-z0-9' ]/g, " ").replace(/\s+/g, " ").trim();

        if (!raw) {
            return null;
        }

        const page = document.body.dataset.page || "";

        // Drop the wake word and polite filler so "assistant, please open my profile" works.
        const t = raw
            .replace(/^(hey |ok |okay )?(voice assistant|assistant|computer)\b ?/, "")
            .replace(/\b(please|kindly|just|now|for me|thank you|thanks|can you|could you|would you|i want to|i would like to|i'd like to|i wanna|let me|take me to|bring me to|show me|go to|open|navigate to|the|my|page)\b/g, " ")
            .replace(/\s+/g, " ")
            .trim();
        const is = (pattern) => pattern.test(raw);

        if (is(/\b(stop listening|that is all|i am done|goodbye|bye bye)\b/)) return { type: "end" };
        if (is(/^(stop|quiet|silence|be quiet|shut up|enough|hush)$/)) return { type: "stop" };
        if (is(/\bvoice (help )?off\b|turn off (the )?voice/)) return { type: "voiceoff" };

        // Voice settings by voice.
        if (is(/\b(close|hide|exit)\b.*\bvoice settings\b|\bclose settings\b/)) return { type: "panel", open: false };
        if (is(/\bvoice settings\b|\bsettings for (the )?voice\b|change (the |your |my )?voice(?! to| into)$/)) return { type: "panel", open: true };
        const style = FCVoice.styleFrom(raw);
        if (style) return { type: "style", style: style };
        if (is(/\b(higher|squeakier|smaller|thinner)\b.*(voice|pitch)|(voice|pitch).*\b(higher|up)\b|\bhigher\b/)) return { type: "pitch", delta: 0.2 };
        if (is(/\b(lower|deeper|bigger|thicker)\b.*(voice|pitch)|(voice|pitch).*\b(lower|down)\b|\bdeeper\b|\blower\b/)) return { type: "pitch", delta: -0.2 };
        if (is(/\b(faster|speed up|talk quicker|quicker)\b/)) return { type: "faster" };
        if (is(/\b(slower|slow down)\b/)) return { type: "slower" };
        if (is(/^(help|commands|instructions)$|what can i (say|do)|what do i say|list (of )?commands/)) return { type: "help" };

        if (is(/log ?out|sign ?out|exit (the )?(site|account)/)) return { type: "logout" };

        if (is(/\b(open|start|turn on) (the )?camera\b|^camera$/)) return { type: "camera" };
        if (is(/\b(take|capture|snap)\b.*\b(photo|picture|selfie)\b|^(capture|take photo|snap)$/)) return { type: "photo" };
        if (is(/\bretake\b|take (it )?again/)) return { type: "retake" };
        if (is(/^(next|continue|next step|go next|proceed)$/)) return { type: "next" };
        if (is(/^(back|previous|go back|previous step)$/)) return { type: "back" };
        if (is(/^(submit|finish|create (an )?account|create)$|submit (the )?form/)) return { type: "submit" };

        // Sentences like "I need help", "ask for a volunteer", "request help".
        const wantsHelp = is(/\b(request|ask|need|want|get|find|call|send)\b.*\b(help|volunteer|assistance|someone|support)\b|\bhelp me\b|i need (a |an )?(help|assistance|volunteer)|tulong|saklolo/);

        // Page names, with forgiving spelling ("assistants", "scholar ship").
        const joined = t.replace(/scholar ship/g, "scholarship").replace(/dash board/g, "dashboard").replace(/log in/g, "login");
        const tokens = joined.split(" ").filter(Boolean);
        let best = null;

        VOICE_PAGES.forEach((entry) => {
            tokens.forEach((token, position) => {
                const near = entry.words.some((word) => {
                    const allowed = word.length >= 8 ? 2 : (word.length >= 5 ? 1 : 0);
                    return token === word || (token.length > 3 && wordDistance(token, word) <= allowed);
                });

                if (near && (!best || position < best.position)) {
                    best = { entry: entry, position: position };
                }
            });
        });

        if (best && best.entry.pwdOnly) {
            if (page === "assistance") {
                return wantsHelp || /\b(new|another)\b/.test(raw) ? { type: "request" } : { type: "here", name: "assistance" };
            }
            if (wantsHelp) return { type: "nav", page: best.entry.page, name: best.entry.name };
        }

        if (best) {
            return { type: "nav", page: best.entry.page, name: best.entry.name };
        }

        if (wantsHelp) {
            return page === "assistance" ? { type: "request" } : { type: "nav", page: "assistance.html", name: "assistance" };
        }

        if (is(/\b(read|repeat|where am i|what is (on )?(this|the) (page|screen)|what page)\b/)) return { type: "read" };

        return null;
    },

    // Click a visible button or link by its words, e.g. "send to volunteers".
    clickByName(phrase) {
        const wanted = String(phrase).toLowerCase().replace(/^(open|click|press|select|choose|go to|tap)\s+/, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

        if (wanted.length < 3) {
            return false;
        }

        const items = [...document.querySelectorAll("a[href], button, [role=button]")].filter((item) => {
            return item.offsetParent !== null && !item.closest(".voice-bar") && !item.closest(".voice-panel") && !item.disabled;
        });
        const match = items.find((item) => {
            const label = FCVoice.clean(item.innerText || item.getAttribute("aria-label") || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
            return label && (label.includes(wanted) || (wanted.includes(label) && label.length > 3));
        });

        if (match) {
            match.click();
            return true;
        }

        return false;
    },

    wizardClick(selector, doneText, missingText) {
        const button = document.querySelector(selector);

        if (button && button.offsetParent !== null && !button.disabled) {
            button.click();
            return doneText ? FCVoice.say(doneText) : Promise.resolve();
        }

        return FCVoice.say(missingText);
    },

    // Count down, then take the photo (the person cannot see the screen).
    async takePhoto() {
        const box = document.querySelector("[data-photo-capture].is-live");

        if (!box) {
            await FCVoice.say("No camera is open. Say open camera first.");
            return;
        }

        await FCVoice.say("Hold still. Taking the photo in 3, 2, 1.");
        await pause(1200);
        const snap = box.querySelector("[data-photo-snap]");

        if (snap && snap.offsetParent !== null) {
            snap.click();
        }
    },

    async goTo(page, name) {
        let target = page;

        if (page === "dashboard") {
            const user = FC.getUser();

            if (!user) {
                await FCVoice.say("You need to sign in first.");
                return "";
            }

            target = FC.dashboardFor(user);
        }

        if (location.pathname.split("/").pop() === target) {
            await FCVoice.say("You are already on " + name + ".");
            return "";
        }

        await FCVoice.say("Opening " + name + ".");
        window.location.href = target;
        return "end";
    },

    // Do what the action says. Returns "end" when the page changes.
    async perform(action) {
        switch (action.type) {
            case "end":
                await FCVoice.say("Okay, I stopped listening. Press F4 when you need me.");
                FCVoice.listenPref = false;
                FCVoice.persist();
                return "end";
            case "stop":
                FCVoice.stop();
                return "";
            case "voiceoff":
                FCVoice.disable();
                return "end";
            case "faster":
                FCVoice.setRate(FCVoice.rate + 0.2);
                return "";
            case "slower":
                FCVoice.setRate(FCVoice.rate - 0.2);
                return "";
            case "pitch":
                FCVoice.setPitch(FCVoice.pitch + action.delta);
                return "";
            case "style":
                await FCVoice.setStyle(action.style, true);
                return "";
            case "panel":
                FCVoice.togglePanel(action.open);
                await FCVoice.say(action.open
                    ? "Voice settings are open. You can say girl voice, kid voice, boy voice, man voice, faster, slower, higher, lower, or normal voice. Say close settings when you are done."
                    : "Voice settings closed.");
                return "";
            case "help":
                await FCVoice.say(FCVoice.commandHelp());
                return "";
            case "read":
                await FCVoice.announcePage(false, "full");
                return "";
            case "logout":
                await FCVoice.say("Logging out. Goodbye.");
                FC.logout();
                return "end";
            case "nav":
                return FCVoice.goTo(action.page, action.name);
            case "here":
                await FCVoice.say("You are already on the " + action.name + " page. Say request help to ask for help, or say where you want to go.");
                return "";
            case "request":
                await FCVoice.requestByVoice();
                return "";
            case "camera":
                await FCVoice.wizardClick("[data-photo-start]:not(.hidden)", "Opening the camera.", "There is no camera on this step.");
                return "";
            case "photo":
                await FCVoice.takePhoto();
                return "";
            case "retake":
                await FCVoice.wizardClick("[data-photo-retake]:not(.hidden)", "Retaking the photo.", "There is no photo to retake.");
                return "";
            case "next":
                await FCVoice.wizardClick("[data-wizard-next]:not(.hidden)", "", "There is no next step here.");
                return "";
            case "back":
                await FCVoice.wizardClick("[data-wizard-back]:not(.hidden)", "", "You are on the first step.");
                return "";
            case "submit":
                await FCVoice.wizardClick("[data-wizard-submit]:not(.hidden)", "", "The submit button is on the last step. Say next to get there.");
                return "";
            default:
                return "";
        }
    },

    // Try every guess the recognizer gave until one makes sense.
    async handleSpeech(texts, typed) {
        const guesses = texts.filter(Boolean);
        let action = null;

        for (const guess of guesses) {
            action = FCVoice.interpret(guess);

            if (action) {
                break;
            }
        }

        if (action) {
            FCVoice.busy = true;

            try {
                return await FCVoice.perform(action);
            } finally {
                FCVoice.busy = false;
            }
        }

        if (guesses.some((guess) => FCVoice.clickByName(guess))) {
            return "";
        }

        // Long chatter is ignored while listening; short or typed text gets an answer.
        const words = (guesses[0] || "").split(" ").length;

        if (typed || words <= 5) {
            await FCVoice.say("Sorry, I did not understand " + (guesses[0] || "that") + ". Say help to hear what you can say.");
        }

        return "";
    },

    // ---------- assistance page: request help by voice ----------

    serviceFrom(text) {
        const table = [
            [/assistive|technology|screen reader|magnif|software|computer/, "Assistive Technology"],
            [/interpret|sign language|sign/, "Sign Language Interpreter"],
            [/transport|ride|commute|travel|get to|going to/, "Accessible Transportation"],
            [/mobility|wheelchair|equipment|walker|carry|crutch|move/, "Mobility and Equipment"],
            [/counsel|peer|talk|support group|someone to talk|stress/, "Counseling and Peer Support"],
            [/application|form|enroll|apply|scholarship|paperwork/, "Application Help"],
            [/other|something else|anything/, "Other"]
        ];
        const found = table.find(([pattern]) => pattern.test(text));
        return found ? found[1] : "";
    },

    async requestByVoice() {
        const form = document.querySelector("#assistanceForm");

        if (!form) {
            await FCVoice.say("Please open the assistance page first. Say assistance.");
            return;
        }

        const problem = await FCVoice.micProblem();

        if (problem) {
            await FCVoice.say(FCVoice.micMessage(problem));
            return;
        }

        FCVoice.busy = true;
        FCVoice.abortListening();

        try {
            const stopped = (answer) => answer === null || /^(cancel|stop|never mind|quit)$/.test(answer.text);
            const capitalize = (value) => value.charAt(0).toUpperCase() + value.slice(1);

            await FCVoice.say("Let's ask for help. You can say cancel at any time.");

            let type = "";
            for (let attempt = 0; attempt < 3 && !type; attempt++) {
                const answer = await FCVoice.ask("What kind of help do you need? Say assistive technology, sign language interpreter, transportation, mobility and equipment, counseling, application help, or other.");
                if (stopped(answer)) { await FCVoice.say("Request cancelled."); return; }
                type = FCVoice.serviceFrom(answer.texts.join(" | "));
            }
            if (!type) { await FCVoice.say("I could not understand the type of help. Request cancelled."); return; }

            const whereAnswer = await FCVoice.ask("Where on campus are you? Say a building, a room, or a landmark. Say skip if you do not want to say.");
            if (stopped(whereAnswer)) { await FCVoice.say("Request cancelled."); return; }
            const where = /^skip$/.test(whereAnswer.text) ? "" : whereAnswer.text;

            const detailsAnswer = await FCVoice.ask("Please describe what you need.");
            if (stopped(detailsAnswer) || !detailsAnswer.text) { await FCVoice.say("I did not get the details. Request cancelled."); return; }
            const details = detailsAnswer.text;

            const urgencyAnswer = await FCVoice.ask("Is it urgent? Say yes or no.");
            if (stopped(urgencyAnswer)) { await FCVoice.say("Request cancelled."); return; }
            const urgent = /\b(yes|yeah|urgent|very)\b/.test(urgencyAnswer.texts.join(" "));

            const confirm = await FCVoice.ask(
                "Here is your request. Help type: " + type + ". " + (where ? "Location: " + where + ". " : "")
                + "Details: " + details + ". " + (urgent ? "Marked as urgent. " : "Not urgent. ")
                + "Say send to send it, or cancel."
            );

            if (!confirm || !/\b(send|yes|okay|confirm|submit)\b/.test(confirm.texts.join(" "))) {
                await FCVoice.say("Okay, I did not send it. You can say request help to start again.");
                return;
            }

            form.elements.type.value = type;
            form.elements.location.value = where ? capitalize(where) : "";
            form.elements.details.value = capitalize(details);
            form.elements.urgency.value = urgent ? "Urgent" : "Normal";
            form.requestSubmit();
        } finally {
            FCVoice.busy = false;
        }
    }
};

/**
 * FUNCTION: setupVoiceAssistant
 * PURPOSE: Start the assistant for PWD accounts (and on the PWD register
 * page). It switches itself on for blind and low-vision accounts, says a
 * short summary of each page, and listens hands-free on every page.
 */
function setupVoiceAssistant() {
    const registerPage = Boolean(document.querySelector("#pwdForm"));

    if (!isPwdAccount() && !registerPage) {
        return;
    }

    FCVoice.mount();

    const voiceRequestButton = document.querySelector("#voiceRequestBtn");

    if (voiceRequestButton) {
        voiceRequestButton.addEventListener("click", () => {
            if (!FCVoice.supported) {
                FC.toast("This browser cannot speak. Please use Chrome, Edge, or Safari.", "error");
                return;
            }

            if (!FCVoice.enabled) {
                FCVoice.enabled = true;
                FCVoice.persist();
                FCVoice.paint();
                document.body.classList.add("has-voice");
            }

            FCVoice.requestByVoice();
        });
    }

    if (!FCVoice.supported) {
        FCVoice.setHint("This browser cannot speak. Please use Chrome, Edge, or Safari.");
        FCVoice.ui.toggle.disabled = true;
        return;
    }

    const me = FC.getUser();
    let auto = false;

    if (me) {
        FCVoice.loadSettings(me.voiceSettings || { rate: me.voiceRate });
        FCVoice.listenPref = me.voiceListen !== false;
        auto = needsVoiceAssist(me);
    } else {
        try {
            const saved = JSON.parse(sessionStorage.getItem("fc_voice_settings") || "null");
            FCVoice.loadSettings(saved);
            FCVoice.listenPref = !saved || saved.listen !== false;
            auto = sessionStorage.getItem("fc_voice") === "1";
        } catch (error) {
            auto = false;
        }
    }

    FCVoice.paintPanel();

    // ----- keyboard shortcuts -----
    document.addEventListener("keydown", (event) => {
        const key = event.key;
        const alt = event.altKey && !event.ctrlKey && !event.metaKey;
        const code = event.code;
        let handled = true;

        if (key === "F8" || (alt && code === "KeyV")) {
            FCVoice.ui.toggle.click();
        } else if (!FCVoice.enabled) {
            return;
        } else if (key === "F2" || (alt && code === "KeyR")) {
            FCVoice.announcePage(false, "full");
        } else if (key === "Escape" && !FCVoice.ui.panel.classList.contains("hidden")) {
            FCVoice.togglePanel(false);
        } else if (key === "Escape" || (alt && code === "KeyS")) {
            FCVoice.stop();
        } else if (key === "F4" || (alt && code === "KeyM")) {
            FCVoice.toggleSession();
        } else if (key === "F9" || (alt && code === "KeyH")) {
            FCVoice.say(FCVoice.commandHelp());
        } else if (key === "F10" || (alt && code === "KeyG")) {
            FCVoice.togglePanel();
        } else {
            handled = false;
        }

        if (handled) {
            event.preventDefault();
        }
    });

    // ----- say what is focused -----
    document.addEventListener("focusin", (event) => {
        if (!FCVoice.enabled || Date.now() - FCVoice.lastAlert < 700) {
            return;
        }

        const element = event.target;

        if (element.matches && element.matches("a, button, input, select, textarea, [role=button]")) {
            FCVoice.say(FCVoice.describe(element));
        }
    });

    // ----- read each wizard step, error and photo message -----
    document.addEventListener("fc:step", (event) => {
        const detail = event.detail;
        let words = FCVoice.collectStep(detail.element);
        const title = String(detail.title);

        // The step's own heading repeats the title, so drop it.
        if (words.toLowerCase().startsWith(title.toLowerCase())) {
            words = words.slice(title.length).trim();
        }

        FCVoice.say("Step " + (detail.index + 1) + " of " + detail.total + ": " + title + ". " + words);
    });

    document.addEventListener("fc:alert", (event) => {
        FCVoice.say(event.detail.message);
        FCVoice.lastAlert = Date.now();
    });

    // ----- turning on when a visual disability is chosen while registering -----
    const form = document.querySelector("#pwdForm");

    if (form) {
        form.addEventListener("change", (event) => {
            const box = event.target;

            if (box.name === "disabilities" && box.checked && isBlindDisability(box.value) && !FCVoice.enabled) {
                FCVoice.enable("You chose a visual disability, so voice help is now on. It will read each step aloud, and you can answer by voice or with the keyboard.");
            }
        });
    }

    // ----- keep listening on every page, whatever happens -----
    window.addEventListener("pagehide", () => {
        FCVoice.stopSession();
        FCVoice.stop();
    });

    // Coming back to this page with the Back button, or to this tab.
    const resume = () => {
        if (FCVoice.enabled && FCVoice.listenPref && !FCVoice.sessionOn && !FCVoice.starting && !FCVoice.fatal) {
            FCVoice.startSession(false);
        }
    };
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) resume(); });

    // A watchdog restarts the listening if it ever stops by itself.
    setInterval(resume, 4000);

    if (auto) {
        FCVoice.enabled = true;
        document.body.classList.add("has-voice");
        FCVoice.paint();

        // Speech needs a key press or tap on a fresh page. Try now; if the
        // browser blocks it, start at the person's first key press or tap.
        FCVoice.announcePage(true);
        FCVoice.setHint("Voice help is on. Press any key or tap the page to start.");

        // Only remove the "press any key" reminder, never an error message.
        const clearReminder = () => {
            const shown = FCVoice.ui.status ? FCVoice.ui.status.textContent : "";

            if (/^(Press any key|Voice help is on)/.test(shown)) {
                FCVoice.setHint("");
            }
        };

        const kick = () => {
            if (!FCVoice.spoken) {
                FCVoice.announcePage(true);
            }
            clearReminder();
            ["keydown", "pointerdown", "touchstart"].forEach((name) => document.removeEventListener(name, kick, true));
        };

        ["keydown", "pointerdown", "touchstart"].forEach((name) => document.addEventListener(name, kick, true));
        setTimeout(() => { if (FCVoice.spoken) clearReminder(); }, 1500);

        // Hands-free listening starts right away.
        if (FCVoice.listenPref) {
            FCVoice.startSession(false);
        }
    }
}


// ============================================================
// 18. INITIALIZE APPLICATION
// ============================================================

document.addEventListener("DOMContentLoaded", () => {
    setupPageProtection();
    guardDashboardAccount();
    guardRolePage();
    setupDashboardLinks();
    setupRoleOnly();
    setupVolunteerLive();
    FC.fillUser();
    FC.updateProfileCompletion();

    setupAdminLogin();
    setupUserLogin();
    setupVolunteerRegistration();
    setupPWDRegistration();
    setupPhotoCapture();
    setupProfileForm();
    setupQuickLocation();
    setupGlobalSearch();
    setupDemoActions();
    setupAdminDashboard();
    setupLogout();
    setupNavigation();
    setupSettingsPage();
    setupReadyStatus();
    setupVolunteerRequests();
    setupAssistancePage();
    setupVoiceAssistant();
    setupHomeNavbar();
    setupHeroSlider();
});
