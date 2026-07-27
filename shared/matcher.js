(function registerMatcher(root, factory) {
  const matcher = factory(root.FormMateFieldSchema || []);
  root.FormMateMatcher = matcher;
  if (typeof module === "object" && module.exports) module.exports = matcher;
})(typeof globalThis !== "undefined" ? globalThis : this, function createMatcher(schema) {
  const SIGNAL_WEIGHTS = {
    label: 1,
    aria: 0.98,
    visual: 0.96,
    placeholder: 0.94,
    name: 0.93,
    id: 0.92,
    nearby: 0.84
  };

  function normalize(value = "") {
    return String(value)
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/([A-Za-z])([0-9])/g, "$1 $2")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .replace(/\blinked in\b/g, "linkedin")
      .replace(/\bgit hub\b/g, "github")
      .replace(/\bwork day\b/g, "workday")
      .trim();
  }

  function match(signals, autocomplete, profile, additionalFields = []) {
    const populatedFields = [...schema, ...additionalFields].filter((candidate) =>
      hasValue(profile[candidate.key])
    );
    return findBestMatch(signals, autocomplete, populatedFields);
  }

  function identify(signals, autocomplete, additionalFields = []) {
    return findBestMatch(signals, autocomplete, [...schema, ...additionalFields]);
  }

  function findBestMatch(signals, autocomplete, candidates) {
    const normalizedAutocomplete = String(autocomplete || "")
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .at(-1);

    const scored = candidates
      .map((candidate) => scoreCandidate(candidate, signals, normalizedAutocomplete))
      .filter((candidate) => candidate.score >= 0.86)
      .sort((a, b) => b.score - a.score);

    if (!scored.length) return null;

    const best = scored[0];
    const runnerUp = scored[1];
    if (runnerUp && best.field.key !== runnerUp.field.key && best.score - runnerUp.score < 0.075) {
      return null;
    }

    return best;
  }

  function scoreCandidate(field, signals, autocomplete) {
    if (autocomplete && field.autocomplete.includes(autocomplete)) {
      return { field, score: 1.2, reason: `autocomplete:${autocomplete}` };
    }

    let bestScore = 0;
    let reason = "";

    for (const signal of signals) {
      const text = normalize(signal.text);
      if (!text || containsExcludedMeaning(text, field.excludes)) continue;

      for (const aliasValue of field.aliases) {
        const alias = normalize(aliasValue);
        const weight = SIGNAL_WEIGHTS[signal.kind] || 0.8;
        let score = 0;

        if (text === alias) {
          score = 1 * weight;
        } else if (containsWholePhrase(text, alias)) {
          const aliasTokens = alias.split(" ").length;
          score = (aliasTokens > 1 ? 0.96 : 0.88) * weight;
        }

        if (score > bestScore) {
          bestScore = score;
          reason = `${signal.kind}:${alias}`;
        }
      }
    }

    return { field, score: bestScore, reason };
  }

  function containsExcludedMeaning(text, excludes) {
    return excludes.some((excluded) => containsWholePhrase(text, normalize(excluded)));
  }

  function containsWholePhrase(text, phrase) {
    return ` ${text} `.includes(` ${phrase} `);
  }

  function hasValue(value) {
    return value === true || value === false || String(value ?? "").trim() !== "";
  }

  return { match, identify, normalize, hasValue };
});
