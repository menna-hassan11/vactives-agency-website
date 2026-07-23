(() => {
  "use strict";

  const isPreview = window.location.protocol === "file:";

  function setStatus(form, type, message) {
    const status = form.querySelector("[data-form-status]");
    if (!status) return;
    status.className = `form-status visible ${type}`;
    status.textContent = message;
    status.setAttribute("role", type === "error" ? "alert" : "status");
  }

  function clearFieldError(field) {
    const wrapper = field.closest(".field") || field.closest(".consent-row") || field.closest("fieldset");
    wrapper?.classList.remove("has-error");
    field.removeAttribute("aria-invalid");
  }

  function showFieldError(field, message) {
    const wrapper = field.closest(".field") || field.closest(".consent-row") || field.closest("fieldset");
    wrapper?.classList.add("has-error");
    field.setAttribute("aria-invalid", "true");
    const error = wrapper?.querySelector(".field-error");
    if (error && message) error.textContent = message;
  }

  function validateField(field) {
    clearFieldError(field);

    if (field.disabled || field.type === "hidden") return true;

    if (field.type === "checkbox" && field.required && !field.checked) {
      showFieldError(field, "Please confirm this box before continuing.");
      return false;
    }

    const value = typeof field.value === "string" ? field.value.trim() : field.value;
    if (field.required && !value) {
      showFieldError(field, "This field is required.");
      return false;
    }

    if (value && field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      showFieldError(field, "Enter a valid email address.");
      return false;
    }

    if (value && field.type === "url") {
      try {
        new URL(value);
      } catch {
        showFieldError(field, "Enter a complete website URL, including https://.");
        return false;
      }
    }

    if (value && field.dataset.minlength && value.length < Number(field.dataset.minlength)) {
      showFieldError(field, `Please provide at least ${field.dataset.minlength} characters.`);
      return false;
    }

    return true;
  }

  function validateRoleGroup(form) {
    const roleInputs = [...form.querySelectorAll('input[name="roles"]')];
    if (!roleInputs.length) return true;
    const fieldset = roleInputs[0].closest("fieldset");
    const checked = roleInputs.some((input) => input.checked);
    fieldset?.classList.toggle("has-error", !checked);
    return checked;
  }

  function validateReferralContact(form) {
    if (form.dataset.formType !== "referral") return true;
    const email = form.querySelector('[name="referredEmail"]');
    const phone = form.querySelector('[name="referredPhone"]');
    if (!email || !phone) return true;
    const valid = Boolean(email.value.trim() || phone.value.trim());
    if (!valid) {
      showFieldError(email, "Provide the referred email or phone number.");
      showFieldError(phone, "Provide the referred email or phone number.");
    } else {
      clearFieldError(email);
      clearFieldError(phone);
    }
    return valid;
  }

  function validateContainer(container, form) {
    const fields = [...container.querySelectorAll("input, select, textarea")];
    const validFields = fields.map(validateField).every(Boolean);
    const rolesValid = container.querySelector('input[name="roles"]') ? validateRoleGroup(form) : true;
    const referralContactValid = container === form ? validateReferralContact(form) : true;

    if (!validFields || !rolesValid || !referralContactValid) {
      const firstInvalid = container.querySelector('[aria-invalid="true"], fieldset.has-error input');
      firstInvalid?.focus();
      return false;
    }
    return true;
  }

  function collectFormData(form) {
    const formData = new FormData(form);
    const payload = {};

    for (const [key, value] of formData.entries()) {
      if (key === "roles") {
        payload.roles = payload.roles || [];
        payload.roles.push(value);
      } else if (payload[key] !== undefined) {
        payload[key] = Array.isArray(payload[key]) ? [...payload[key], value] : [payload[key], value];
      } else {
        payload[key] = value;
      }
    }

    payload.privacyPolicyVersion = "2026-07-draft";
    payload.consentTimestamp = new Date().toISOString();
    payload.sourcePage = window.location.href;
    return payload;
  }

  async function submitForm(form, endpoint) {
    const submitButton = form.querySelector('button[type="submit"]');
    const originalText = submitButton?.textContent;

    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "Sending…";
    }

    setStatus(form, "info", "Securely validating your information…");

    try {
      if (isPreview) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        setStatus(form, "success", "Preview validated successfully. Run the included Node server to store submissions and send notifications.");
        window.VActivesTrack?.(`${form.dataset.formType}_preview_validated`);
        return;
      }

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(collectFormData(form)),
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.message || "We could not submit the form. Please check your information and try again.");
      }

      setStatus(form, "success", result.message || "Thank you. Your request has been received and the VActives team will contact you shortly.");
      form.reset();
      window.VActivesTrack?.(`${form.dataset.formType}_submitted`);

      if (form.dataset.multiStep === "true") {
        setStep(form, 0);
      }
    } catch (error) {
      setStatus(form, "error", error.message || "Something went wrong. Please try again or contact VActives directly.");
      window.VActivesTrack?.(`${form.dataset.formType}_error`);
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = originalText;
      }
    }
  }

  function setStep(form, index) {
    const steps = [...form.querySelectorAll("[data-form-step]")];
    const segments = [...form.querySelectorAll("[data-progress-segment]")];
    const safeIndex = Math.max(0, Math.min(index, steps.length - 1));
    const shouldFocusHeading = form.dataset.currentStep !== undefined;

    steps.forEach((step, stepIndex) => {
      step.classList.toggle("active", stepIndex === safeIndex);
      step.setAttribute("aria-hidden", String(stepIndex !== safeIndex));
    });

    segments.forEach((segment, segmentIndex) => {
      segment.classList.toggle("active", segmentIndex === safeIndex);
      segment.classList.toggle("complete", segmentIndex < safeIndex);
    });

    form.dataset.currentStep = String(safeIndex);
    const currentHeading = steps[safeIndex]?.querySelector("h3");
    if (shouldFocusHeading) currentHeading?.focus?.({ preventScroll: true });
  }

  document.querySelectorAll("form[data-form-type]").forEach((form) => {
    form.addEventListener("input", (event) => {
      if (event.target.matches("input, select, textarea")) clearFieldError(event.target);
      if (event.target.name === "roles") validateRoleGroup(form);
    });

    form.addEventListener("focusin", () => {
      if (!form.dataset.trackedStart) {
        form.dataset.trackedStart = "true";
        window.VActivesTrack?.(`${form.dataset.formType}_started`);
      }
    }, { once: true });

    if (form.dataset.multiStep === "true") {
      setStep(form, 0);

      form.querySelectorAll("[data-next-step]").forEach((button) => {
        button.addEventListener("click", () => {
          const current = Number(form.dataset.currentStep || 0);
          const currentStep = form.querySelectorAll("[data-form-step]")[current];
          if (validateContainer(currentStep, form)) {
            setStep(form, current + 1);
            form.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        });
      });

      form.querySelectorAll("[data-prev-step]").forEach((button) => {
        button.addEventListener("click", () => {
          const current = Number(form.dataset.currentStep || 0);
          setStep(form, current - 1);
          form.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      });
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const activeStep = form.querySelector("[data-form-step].active") || form;
      const valid = validateContainer(activeStep, form) && validateContainer(form, form);
      if (!valid) {
        setStatus(form, "error", "Please review the highlighted fields before submitting.");
        return;
      }
      await submitForm(form, form.action);
    });
  });

  const startDate = document.querySelector('input[type="date"][name="desiredStartDate"]');
  if (startDate) {
    const today = new Date();
    const local = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().split("T")[0];
    startDate.min = local;
  }
})();
