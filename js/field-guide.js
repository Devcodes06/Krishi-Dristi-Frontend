/* District suggestions stay on this device. See maps/README.md for coverage. */
(function () {
  const aliases = {
    // MODEL_CARD.md documents the Purba prior and the legacy input's leading space.
    "Purba Bardhaman": " Bardhaman",
    "Medinipur West": "Paschim Medinipur (West Medinipur)",
    "Medinipur East": "Purba Medinipur (East Medinipur)",
    "Maldah": "Malda",
    "Uttar Dinajpur": "Uttar Dinajpur (North Dinajpur)"
  };

  function season(date = new Date()) {
    const month = Number(new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata", month: "numeric"
    }).format(date));
    // Match climate_lookup.py. Prefer the main season during Summer overlaps.
    if (month >= 6 && month <= 10) return "Kharif";
    if (month === 4 || month === 5) return "Summer";
    return "Rabi";
  }

  function locate(map, { latitude, longitude, accuracy }) {
    if (![latitude, longitude, accuracy].every(Number.isFinite) || accuracy < 0) return {};
    const east = 111320 * Math.cos(latitude * Math.PI / 180);
    // Use local metres for distance to edges. Allow extra room for map simplification.
    const margin = accuracy + 500;
    let match;
    for (const [name, polygons] of Object.entries(map)) {
      for (const rings of polygons) {
        let inside = false;
        // Even-odd rule accounts for holes. Each ring repeats its first vertex.
        for (const ring of rings) {
          let x = (ring[0][0] - longitude) * east;
          let y = (ring[0][1] - latitude) * 110800;
          for (let i = 1; i < ring.length; i++) {
            const nx = (ring[i][0] - longitude) * east;
            const ny = (ring[i][1] - latitude) * 110800;
            const dx = nx - x, dy = ny - y;
            const t = Math.max(0, Math.min(1, -(x * dx + y * dy) / (dx * dx + dy * dy || 1)));
            if (Math.hypot(x + t * dx, y + t * dy) <= margin) return { uncertain: true };
            if ((y > 0) !== (ny > 0) && x - y * dx / dy > 0) inside = !inside;
            x = nx;
            y = ny;
          }
        }
        if (inside) {
          if (match && match !== name) return { uncertain: true };
          match = name;
        }
      }
    }
    const value = aliases[match] || match;
    return { name: match, district: KRISHI.CONFIG.DISTRICTS.includes(value) ? value : null };
  }

  KRISHI.fieldGuide = { locate, season };
})();
