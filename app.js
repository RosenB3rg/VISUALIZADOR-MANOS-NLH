"use strict";

import { createClient } from "@supabase/supabase-js";

const LEGACY_STORAGE_KEY = "river-nlh-hands-v1";
const THEME_STORAGE_KEY = "river-nlh-theme-v1";
const SUITS = { s: "♠", h: "♥", d: "♦", c: "♣" };
const PREFLOP_RANKS = ["A", "K", "Q", "J", "T", "9", "8", "7", "6", "5", "4", "3", "2"];
const PREFLOP_RANGES = {
  UTG: "22+, A2s+, K9s+, Q9s+, J9s+, T8s+, 98s, 87s, AJo+, KQo",
  HJ: "22+, A2s+, K7s+, Q8s+, J8s+, T7s+, 97s+, 86s+, 75s+, 65s, 54s, ATo+, KJo+, QJo",
  CO: "22+, A2s+, K5s+, Q7s+, J7s+, T7s+, 96s+, 85s+, 75s+, 64s+, 54s, A8o+, KTo+, QTo+, JTo",
  BTN: "22+, A2s+, K2s+, Q4s+, J5s+, T5s+, 95s+, 84s+, 74s+, 64s+, 54s, A2o+, K8o+, Q8o+, J8o+, T8o+, 98o, 87o, 76o",
  SB: "22+, A2s+, K2s+, Q5s+, J6s+, T6s+, 96s+, 85s+, 75s+, 64s+, 54s, A2o+, K8o+, Q9o+, J9o+, T9o, 98o"
};
const state = {
  hands: [],
  localHands: loadHands(),
  selected: null,
  replayPlayers: [],
  selectedActionIndex: -1,
  soundEnabled: true,
  audioContext: null,
  preflopPosition: "UTG",
  supabase: null,
  user: null,
  group: null,
  profiles: [],
  handsChannel: null,
  authSubscription: null,
  authMode: "signin",
  workspaceLoading: false,
  toastTimer: null
};
const elements = {
  authScreen: document.querySelector("#auth-screen"),
  authForm: document.querySelector("#auth-form"),
  authTitle: document.querySelector("#auth-title"),
  authSubmit: document.querySelector("#auth-submit"),
  authToggle: document.querySelector("#auth-toggle"),
  authMessage: document.querySelector("#auth-message"),
  displayNameField: document.querySelector("#display-name-field"),
  displayName: document.querySelector("#display-name"),
  accountEmail: document.querySelector("#account-email"),
  accountPassword: document.querySelector("#account-password"),
  configWarning: document.querySelector("#config-warning"),
  groupScreen: document.querySelector("#group-screen"),
  createGroupForm: document.querySelector("#create-group-form"),
  groupName: document.querySelector("#group-name"),
  joinGroupForm: document.querySelector("#join-group-form"),
  groupCode: document.querySelector("#group-code"),
  groupMessage: document.querySelector("#group-message"),
  groupSignout: document.querySelector("#group-signout"),
  appShell: document.querySelector("#app-shell"),
  groupLabel: document.querySelector("#group-label"),
  invite: document.querySelector("#invite-button"),
  profileFilter: document.querySelector("#profile-filter"),
  themeToggle: document.querySelector("#theme-toggle"),
  themeIcon: document.querySelector("#theme-icon"),
  accountAvatar: document.querySelector("#account-avatar"),
  signout: document.querySelector("#signout-button"),
  migrate: document.querySelector("#migrate-button"),
  totalProfit: document.querySelector("#total-profit"),
  totalHands: document.querySelector("#total-hands"),
  averageProfit: document.querySelector("#average-profit"),
  chartTotal: document.querySelector("#chart-total"),
  chartPeriodTag: document.querySelector("#chart-period-tag"),
  profitPeriodCaption: document.querySelector("#profit-period-caption"),
  handCount: document.querySelector("#hand-count"),
  showingCount: document.querySelector("#showing-count"),
  handsBody: document.querySelector("#hands-body"),
  emptyState: document.querySelector("#empty-state"),
  search: document.querySelector("#search-input"),
  sort: document.querySelector("#sort-select"),
  periodFilter: document.querySelector("#period-filter"),
  periodDate: document.querySelector("#period-date"),
  periodDateWrap: document.querySelector("#period-date-wrap"),
  preflopTabs: document.querySelector("#preflop-position-tabs"),
  preflopChartTitle: document.querySelector("#preflop-chart-title"),
  preflopGrid: document.querySelector("#preflop-grid"),
  preflopRangeCount: document.querySelector("#preflop-range-count"),
  beaver: document.querySelector("#beaver"),
  file: document.querySelector("#file-input"),
  clear: document.querySelector("#clear-button"),
  dialog: document.querySelector("#hand-dialog"),
  dialogContent: document.querySelector("#dialog-content"),
  toast: document.querySelector("#toast")
};

function loadHands() {
  try {
    const saved = JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY) || "[]");
    return Array.isArray(saved)
      ? saved.filter(hand => hand && hand.id && hand.board && typeof hand.board === "object" && Array.isArray(hand.boardCards))
      : [];
  } catch (error) {
    console.error("No se pudieron leer las manos guardadas.", error);
    return [];
  }
}

function setMessage(element, message, isError = false) {
  element.textContent = message;
  element.classList.toggle("error", isError);
}

function showAccountScreen(screen) {
  elements.authScreen.hidden = screen !== "auth";
  elements.groupScreen.hidden = screen !== "group";
  elements.appShell.hidden = screen !== "app";
}

function profileName(userId) {
  return state.profiles.find(profile => profile.id === userId)?.display_name || "Miembro";
}

async function fetchGroupHands() {
  const { data, error } = await state.supabase
    .from("hands")
    .select("hand_key, owner_id, payload")
    .eq("group_id", state.group.id)
    .order("created_at", { ascending: false });
  if (error) throw error;
  state.hands = data.map(row => ({
    ...row.payload,
    id: row.hand_key,
    ownerId: row.owner_id,
    ownerName: profileName(row.owner_id)
  }));
}

async function fetchGroupProfiles() {
  const { data: members, error: membersError } = await state.supabase
    .from("group_members")
    .select("user_id")
    .eq("group_id", state.group.id);
  if (membersError) throw membersError;
  const { data: profiles, error: profilesError } = await state.supabase
    .from("profiles")
    .select("id, display_name")
    .in("id", members.map(member => member.user_id));
  if (profilesError) throw profilesError;
  const selectedProfile = elements.profileFilter.value;
  state.profiles = profiles;
  elements.profileFilter.innerHTML = `<option value="all">Todos los perfiles</option>${profiles
    .map(profile => `<option value="${escapeHtml(profile.id)}">${escapeHtml(profile.display_name)}</option>`)
    .join("")}`;
  if (profiles.some(profile => profile.id === selectedProfile)) elements.profileFilter.value = selectedProfile;
}

async function refreshGroupData() {
  await fetchGroupProfiles();
  await fetchGroupHands();
  render();
}

function subscribeToGroup() {
  if (state.handsChannel) void state.supabase.removeChannel(state.handsChannel);
  state.handsChannel = state.supabase
    .channel(`group-${state.group.id}`)
    .on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "hands",
      filter: `group_id=eq.${state.group.id}`
    }, () => {
      fetchGroupHands().then(render).catch(error => {
        console.error("No se pudieron actualizar las manos del grupo.", error);
        showToast("No se pudieron actualizar las manos compartidas.");
      });
    })
    .on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "group_members",
      filter: `group_id=eq.${state.group.id}`
    }, () => {
      refreshGroupData().catch(error => {
        console.error("No se pudieron actualizar los perfiles del grupo.", error);
        showToast("No se pudieron actualizar los perfiles compartidos.");
      });
    })
    .subscribe(status => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        console.error(`La sincronización en vivo falló: ${status}.`);
        showToast("La sincronización en vivo no está disponible. Recargá la página para actualizar.");
      }
    });
}

async function initializeWorkspace(session) {
  if (state.workspaceLoading || (state.group && state.user?.id === session.user.id)) return;
  state.workspaceLoading = true;
  state.user = session.user;
  showAccountScreen("group");
  setMessage(elements.groupMessage, "Cargando tu grupo…");
  try {
    const { data: memberships, error: membershipsError } = await state.supabase
      .from("group_members")
      .select("group_id")
      .eq("user_id", state.user.id);
    if (membershipsError) throw membershipsError;
    if (!memberships.length) {
      state.group = null;
      state.profiles = [];
      state.hands = [];
      setMessage(elements.groupMessage, "");
      return;
    }

    const { data: group, error: groupError } = await state.supabase
      .from("groups")
      .select("id, name, invite_code")
      .eq("id", memberships[0].group_id)
      .single();
    if (groupError) throw groupError;
    state.group = group;

    await fetchGroupProfiles();
    await fetchGroupHands();
    elements.groupLabel.textContent = group.name;
    elements.accountAvatar.textContent = (profileName(state.user.id)[0] || "R").toUpperCase();
    elements.migrate.hidden = state.localHands.length === 0;
    elements.migrate.textContent = `Sincronizar ${state.localHands.length} manos locales`;
    subscribeToGroup();
    setMessage(elements.groupMessage, "");
    showAccountScreen("app");
    render();
  } catch (error) {
    console.error("No se pudo cargar el grupo compartido.", error);
    setMessage(elements.groupMessage, error.message || "No se pudo cargar el grupo.", true);
    showAccountScreen("group");
  } finally {
    state.workspaceLoading = false;
  }
}

async function initializeApp() {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    showAccountScreen("auth");
    elements.authForm.hidden = true;
    elements.authToggle.hidden = true;
    elements.configWarning.hidden = false;
    setMessage(elements.authMessage, "River necesita conectarse con Supabase antes de iniciar sesión.", true);
    return;
  }

  state.supabase = createClient(url, anonKey);
  const { data, error } = await state.supabase.auth.getSession();
  if (error) {
    console.error("No se pudo restaurar la sesión.", error);
    showAccountScreen("auth");
    setMessage(elements.authMessage, "No se pudo restaurar tu sesión. Volvé a iniciar sesión.", true);
    return;
  }
  const { data: authListener } = state.supabase.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") {
      if (state.handsChannel) {
        void state.supabase.removeChannel(state.handsChannel);
        state.handsChannel = null;
      }
      state.user = null;
      state.group = null;
      state.profiles = [];
      state.hands = [];
      showAccountScreen("auth");
      return;
    }
    if (session) setTimeout(() => initializeWorkspace(session), 0);
  });
  state.authSubscription = authListener.subscription;
  if (data.session) await initializeWorkspace(data.session);
  else showAccountScreen("auth");
}

async function uploadHands(hands) {
  if (!hands.length) return;
  const rows = hands.map(hand => ({
    group_id: state.group.id,
    owner_id: state.user.id,
    hand_key: hand.id,
    payload: hand
  }));
  const { error } = await state.supabase
    .from("hands")
    .upsert(rows, { onConflict: "group_id,hand_key", ignoreDuplicates: true });
  if (error) throw error;
  await fetchGroupHands();
  render();
}

async function signOut() {
  const { error } = await state.supabase.auth.signOut();
  if (error) {
    console.error("No se pudo cerrar la sesión.", error);
    showToast("No se pudo cerrar la sesión.");
  }
}

async function migrateLocalHands() {
  if (!state.localHands.length) return;
  elements.migrate.disabled = true;
  try {
    await uploadHands(state.localHands);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    const migratedCount = state.localHands.length;
    state.localHands = [];
    elements.migrate.hidden = true;
    showToast(`${migratedCount} manos locales sincronizadas con el grupo.`);
  } catch (error) {
    console.error("No se pudieron sincronizar las manos locales.", error);
    showToast(error.message || "No se pudieron sincronizar las manos locales.");
  } finally {
    elements.migrate.disabled = false;
  }
}

elements.authToggle.addEventListener("click", () => {
  state.authMode = state.authMode === "signin" ? "signup" : "signin";
  const isSignup = state.authMode === "signup";
  elements.authTitle.textContent = isSignup ? "Creá tu perfil" : "Entrá a River";
  elements.authSubmit.textContent = isSignup ? "Crear cuenta" : "Iniciar sesión";
  elements.authToggle.textContent = isSignup ? "¿Ya tenés cuenta? Iniciar sesión" : "¿No tenés cuenta? Crear una";
  elements.displayNameField.hidden = !isSignup;
  elements.displayName.required = isSignup;
  elements.accountPassword.autocomplete = isSignup ? "new-password" : "current-password";
  setMessage(elements.authMessage, "");
});

elements.authForm.addEventListener("submit", async event => {
  event.preventDefault();
  elements.authSubmit.disabled = true;
  setMessage(elements.authMessage, "");
  try {
    const email = elements.accountEmail.value.trim();
    const password = elements.accountPassword.value;
    const result = state.authMode === "signup"
      ? await state.supabase.auth.signUp({
        email,
        password,
        options: { data: { display_name: elements.displayName.value.trim() } }
      })
      : await state.supabase.auth.signInWithPassword({ email, password });
    if (result.error) throw result.error;
    if (state.authMode === "signup" && !result.data.session) {
      setMessage(elements.authMessage, "Cuenta creada. Revisá tu email para confirmarla y después iniciá sesión.");
    } else if (state.authMode === "signin") {
      setMessage(elements.authMessage, "Sesión iniciada. Cargando el grupo…");
    }
  } catch (error) {
    console.error("Falló la autenticación.", error);
    setMessage(elements.authMessage, error.message || "No se pudo completar el acceso.", true);
  } finally {
    elements.authSubmit.disabled = false;
  }
});

elements.createGroupForm.addEventListener("submit", async event => {
  event.preventDefault();
  const button = elements.createGroupForm.querySelector("button[type=submit]");
  button.disabled = true;
  setMessage(elements.groupMessage, "");
  try {
    const { error } = await state.supabase.rpc("create_group", { group_name: elements.groupName.value.trim() });
    if (error) throw error;
    await initializeWorkspace({ user: state.user });
  } catch (error) {
    console.error("No se pudo crear el grupo.", error);
    setMessage(elements.groupMessage, error.message || "No se pudo crear el grupo.", true);
  } finally {
    button.disabled = false;
  }
});

elements.joinGroupForm.addEventListener("submit", async event => {
  event.preventDefault();
  const button = elements.joinGroupForm.querySelector("button[type=submit]");
  button.disabled = true;
  setMessage(elements.groupMessage, "");
  try {
    const { error } = await state.supabase.rpc("join_group", { group_invite_code: elements.groupCode.value.trim() });
    if (error) throw error;
    await initializeWorkspace({ user: state.user });
  } catch (error) {
    console.error("No se pudo unir al grupo.", error);
    setMessage(elements.groupMessage, error.message || "No se pudo unir al grupo.", true);
  } finally {
    button.disabled = false;
  }
});

elements.invite.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(state.group.invite_code);
    showToast("Código de invitación copiado.");
  } catch (error) {
    console.error("No se pudo copiar el código de invitación.", error);
    showToast(`Compartí este código con tu amigo: ${state.group.invite_code}`);
  }
});
elements.profileFilter.addEventListener("change", render);
elements.signout.addEventListener("click", signOut);
elements.groupSignout.addEventListener("click", signOut);
elements.migrate.addEventListener("click", migrateLocalHands);
elements.clear.addEventListener("click", async () => {
  if (!state.user || !state.group || !confirm("¿Eliminar todas las manos subidas por tu perfil? Las manos de los demás miembros quedan intactas.")) return;
  elements.clear.disabled = true;
  try {
    const { error } = await state.supabase
      .from("hands")
      .delete()
      .eq("group_id", state.group.id)
      .eq("owner_id", state.user.id);
    if (error) throw error;
    await fetchGroupHands();
    render();
  } catch (error) {
    console.error("No se pudieron eliminar tus manos.", error);
    showToast(error.message || "No se pudieron eliminar tus manos.");
  } finally {
    elements.clear.disabled = false;
  }
});

function money(value, currency) {
  if (value === null || !Number.isFinite(value)) return "—";
  const mark = currency || "$";
  return `${value < 0 ? "−" : ""}${mark}${Math.abs(value).toFixed(2)}`;
}

function parseAmount(text) {
  const match = String(text).replace(/,/g, ".").match(/(?:[$€£]\s*)?(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : null;
}

function cleanPlayer(value) {
  return value.trim().replace(/^["']|["']$/g, "");
}

function parseCards(text) {
  return (text.match(/(?:10|[2-9TJQKA])[shdc]/gi) || []).map(card => card[0].toUpperCase() === "1" ? `T${card.slice(-1).toLowerCase()}` : `${card.slice(0, -1).toUpperCase()}${card.slice(-1).toLowerCase()}`);
}

function handBlocks(text) {
  const starts = [...text.matchAll(/(?:Poker Hand|Hand)\s*#/gi)].map(match => match.index);
  if (!starts.length) return [];
  return starts.map((start, index) => text.slice(start, starts[index + 1] ?? text.length).trim()).filter(Boolean);
}

function parseHand(block) {
  const firstLine = block.split(/\r?\n/, 1)[0].trim();
  const id = firstLine.match(/(?:Poker Hand|Hand)\s*#\s*([^:\s]+)/i)?.[1] || firstLine;
  const dateMatch = firstLine.match(/-\s*(\d{4}[/-]\d{2}[/-]\d{2})\s+(\d{2}:\d{2}:\d{2})/);
  const date = dateMatch ? new Date(`${dateMatch[1].replace(/\//g, "-")}T${dateMatch[2]}`) : null;
  const tableMatch = block.match(/Table\s+['"]?([^'"\r\n]+?)['"]?(?:\s+\d+-max|\s+Seat\s+#|\r?\n)/i);
  const players = [...block.matchAll(/^Seat\s+(\d+):\s+(.+?)\s+\((?:[$€£]\s*)?([\d]+(?:[.,]\d+)?)\s+in chips\)(.*)$/gim)]
    .map(match => ({
      seat: Number(match[1]),
      name: cleanPlayer(match[2]),
      stack: Number(match[3].replace(",", ".")),
      position: match[4].match(/\((button|small blind|big blind)\)/i)?.[1] || ""
    }));
  const gameMatch = firstLine.match(/:\s*(?:.*?No Limit\s*)?\(([^)]+)\)/i);
  const stakeText = gameMatch?.[1] || "";
  const stakeValues = [...stakeText.matchAll(/(?:[$€£]\s*)?(\d+(?:[.,]\d+)?)/g)].map(match => Number(match[1].replace(",", ".")));
  const currency = stakeText.match(/[$€£]/)?.[0] || "$";
  const heroMatch = block.match(/Dealt to\s+(.+?)\s+\[([^\]]+)\]/i);
  const hero = heroMatch ? cleanPlayer(heroMatch[1]) : null;
  const holeCards = heroMatch ? parseCards(heroMatch[2]) : [];
  const board = {};
  for (const street of ["FLOP", "TURN", "RIVER"]) {
    const pattern = new RegExp(`\\*\\*\\*\\s*${street}\\s*\\*\\*\\*([^\\r\\n]*)`, "i");
    const match = block.match(pattern);
    if (match) {
      const groups = [...match[1].matchAll(/\[([^\]]+)\]/g)];
      const cards = street === "FLOP" ? groups[0]?.[1] : groups[groups.length - 1]?.[1];
      board[street.toLowerCase()] = cards ? parseCards(cards) : [];
    }
  }
  const boardCards = [...(board.flop || []), ...(board.turn || []), ...(board.river || [])];
  const contributions = new Map();
  const streetContributions = new Map();
  const collected = new Map();
  const actions = [];
  const actionPattern = /^(.+?):\s*(posts\s+(?:the\s+)?(?:small blind|big blind ante|big blind|ante|straddle|dead blind)|calls|bets|raises|collected|shows|mucks|folds|checks|is\s+all-in|is\s+all in)\b(.*)$/i;
  let street = "Preflop";
  for (const line of block.split(/\r?\n/)) {
    const streetMatch = line.match(/\*\*\*\s*(HOLE CARDS|FLOP|TURN|RIVER|SHOW DOWN)\s*\*\*\*/i);
    if (streetMatch) {
      street = streetMatch[1].replace("HOLE CARDS", "Preflop").replace("SHOW DOWN", "Showdown");
      if (["FLOP", "TURN", "RIVER"].includes(street)) streetContributions.clear();
    }
    const actionMatch = line.match(actionPattern);
    if (!actionMatch) continue;
    const player = cleanPlayer(actionMatch[1]);
    const verb = actionMatch[2].toLowerCase();
    const detail = actionMatch[3].trim();
    const amount = parseAmount(detail);
    let contribution = 0;
    if (verb.startsWith("collected") && amount !== null) {
      collected.set(player, (collected.get(player) || 0) + amount);
    } else if (verb.startsWith("posts") || ["calls", "bets", "raises"].includes(verb) || verb.startsWith("is ")) {
      if (amount !== null) {
        contribution = amount;
        if (verb === "raises") {
          const raiseTo = parseAmount(detail.match(/\bto\s+(.+)/i)?.[1] || "");
          if (raiseTo !== null) contribution = Math.max(0, raiseTo - (streetContributions.get(player) || 0));
        }
        contributions.set(player, (contributions.get(player) || 0) + contribution);
        if (!(verb.startsWith("posts") && /\bante\b/i.test(verb))) {
          streetContributions.set(player, (streetContributions.get(player) || 0) + contribution);
        }
      }
    }
    actions.push({
      street,
      player,
      action: `${actionMatch[2]}${detail ? ` ${detail}` : ""}`,
      amount,
      contribution,
      payout: verb.startsWith("collected") ? amount || 0 : 0
    });
  }
  for (const line of block.split(/\r?\n/)) {
    const summary = line.match(/^Seat\s+\d+:\s+(.+?)\s+(?:collected|won)\s+\(?((?:[$€£]\s*)?\d+(?:[.,]\d+)?)\)?/i);
    if (!summary) continue;
    const player = cleanPlayer(summary[1]
      .replace(/\s+\([^)]*\)/g, "")
      .replace(/\s+showed\s+\[[^\]]+\].*$/i, "")
      .replace(/\s+and$/i, ""));
    const amount = parseAmount(summary[2]);
    if (amount !== null) {
      collected.set(player, amount);
      if (!actions.some(action => action.player === player && action.payout > 0)) {
        actions.push({ street: "Showdown", player, action: `collected ${summary[2]}`, amount, payout: amount });
      }
    }
  }
  const returned = block.match(/Uncalled bet\s*\(([^)]+)\)\s*returned to\s+(.+)/i);
  if (returned) {
    const returnedAmount = parseAmount(returned[1]);
    const returnedPlayer = cleanPlayer(returned[2]);
    if (returnedAmount !== null) contributions.set(returnedPlayer, Math.max(0, (contributions.get(returnedPlayer) || 0) - returnedAmount));
  }
  const profit = hero ? (collected.get(hero) || 0) - (contributions.get(hero) || 0) : null;
  const potMatch = block.match(/Total pot\s+([^|\r\n]+)/i);
  return {
    id,
    date: date && Number.isFinite(date.getTime()) ? date.toISOString() : null,
    table: tableMatch?.[1]?.trim() || "GGPoker",
    stakes: stakeValues.length >= 2 ? `${currency}${stakeValues[0].toFixed(2)} / ${currency}${stakeValues[1].toFixed(2)}` : "NLH",
    bigBlind: stakeValues.length >= 2 ? stakeValues[1] : null,
    currency,
    hero,
    players,
    holeCards,
    board,
    boardCards,
    profit,
    pot: parseAmount(potMatch?.[1] || ""),
    actions
  };
}

async function readZip(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error(`${file.name}: el archivo ZIP está dañado o no es compatible.`);
  const entries = view.getUint16(end + 10, true);
  let cursor = view.getUint32(end + 16, true);
  const texts = [];
  for (let i = 0; i < entries; i++) {
    if (view.getUint32(cursor, true) !== 0x02014b50) throw new Error(`${file.name}: no se pudo leer el contenido del ZIP.`);
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    cursor += 46 + nameLength + extraLength + commentLength;
    if (!/\.(txt|hh)$/i.test(name) || name.includes("__MACOSX/")) continue;
    if (view.getUint32(localOffset, true) !== 0x04034b50) throw new Error(`${name}: cabecera de archivo ZIP inválida.`);
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = bytes.slice(dataStart, dataStart + compressedSize);
    let data;
    if (method === 0) data = compressed;
    else if (method === 8 && typeof DecompressionStream !== "undefined") {
      const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      data = new Uint8Array(await new Response(stream).arrayBuffer());
    } else {
      throw new Error(`${name}: método de compresión ZIP no compatible en este navegador.`);
    }
    texts.push(new TextDecoder().decode(data));
  }
  return texts;
}

async function importFiles(files) {
  if (!files.length) return;
  const imported = [];
  let seen = 0;
  try {
    for (const file of files) {
      const contents = /\.zip$/i.test(file.name) ? await readZip(file) : [await file.text()];
      for (const text of contents) {
        const blocks = handBlocks(text);
        seen += blocks.length;
        imported.push(...blocks.map(parseHand).filter(hand => hand && hand.id));
      }
    }
    if (!seen) {
      showToast("No encontré manos reconocibles. Verifica que el archivo sea un historial de GGPoker.");
      return;
    }
    const existing = new Set(state.hands.map(hand => hand.id));
    const unique = imported.filter(hand => {
      if (existing.has(hand.id)) return false;
      existing.add(hand.id);
      return true;
    });
    await uploadHands(unique);
    const duplicates = imported.length - unique.length;
    showToast(`${unique.length} ${unique.length === 1 ? "mano importada" : "manos importadas"}${duplicates ? ` · ${duplicates} duplicadas omitidas` : ""}.`);
  } catch (error) {
    console.error("Falló la importación del historial.", error);
    showToast(error instanceof Error ? error.message : "No se pudo leer el archivo.");
  } finally {
    elements.file.value = "";
  }
}

function formatDate(date) {
  if (!date) return "Fecha desconocida";
  return new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(date));
}

function cardMarkup(card, extraClass = "") {
  if (card === "??") {
    return `<span class="playing-card${extraClass ? ` ${extraClass}` : ""}" aria-label="Carta oculta">?</span>`;
  }
  const rank = card.slice(0, -1);
  const suit = SUITS[card.slice(-1)];
  const red = card.endsWith("h") || card.endsWith("d");
  return `<span class="playing-card${red ? " red" : ""}${extraClass ? ` ${extraClass}` : ""}">${rank}${suit}</span>`;
}

function boardMarkup(hand, compact = true) {
  const cards = hand.boardCards || [];
  if (!cards.length) return `<span class="cards-ellipsis">Sin board</span>`;
  const visible = compact ? cards.slice(0, 5) : cards;
  return `<span class="cards">${visible.map(card => cardMarkup(card)).join("")}${compact && cards.length < 5 ? `<span class="cards-ellipsis">${"· ".repeat(5 - cards.length).trim()}</span>` : ""}</span>`;
}

function getProfileHands() {
  const profileId = elements.profileFilter.value;
  return profileId === "all" ? state.hands : state.hands.filter(hand => hand.ownerId === profileId);
}

function getLocalDateValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getPeriodHands(hands) {
  const period = elements.periodFilter.value;
  if (period === "all") return hands;
  if (!elements.periodDate.value) return [];

  const referenceDate = new Date(`${elements.periodDate.value}T00:00:00`);
  if (!Number.isFinite(referenceDate.getTime())) return [];
  const start = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  let end;

  if (period === "day") {
    end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
  } else if (period === "week") {
    start.setDate(start.getDate() - (start.getDay() + 6) % 7);
    end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
  } else if (period === "month") {
    start.setDate(1);
    end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
  } else {
    start.setMonth(0, 1);
    end = new Date(start.getFullYear() + 1, 0, 1);
  }

  return hands.filter(hand => {
    if (!hand.date) return false;
    const timestamp = new Date(hand.date).getTime();
    return Number.isFinite(timestamp) && timestamp >= start.getTime() && timestamp < end.getTime();
  });
}

function getVisibleHands(profileHands = getProfileHands()) {
  const query = elements.search.value.trim().toLowerCase();
  const filtered = profileHands.filter(hand => !query || [hand.id, hand.table, hand.hero, hand.ownerName].some(value => String(value || "").toLowerCase().includes(query)));
  const sort = elements.sort.value;
  return filtered.sort((a, b) => {
    if (sort === "profit-desc") return (b.profit ?? -Infinity) - (a.profit ?? -Infinity);
    if (sort === "profit-asc") return (a.profit ?? Infinity) - (b.profit ?? Infinity);
    const dateA = a.date ? new Date(a.date).getTime() : 0;
    const dateB = b.date ? new Date(b.date).getTime() : 0;
    return sort === "date-asc" ? dateA - dateB : dateB - dateA;
  });
}

function render() {
  const profileHands = getPeriodHands(getProfileHands());
  const validProfits = profileHands.map(hand => hand.profit).filter(Number.isFinite);
  const total = validProfits.reduce((sum, value) => sum + value, 0);
  const currency = profileHands[0]?.currency || "$";
  const period = elements.periodFilter.value;
  const periodLabels = { all: "GLOBAL", day: "DÍA", week: "SEMANA", month: "MES", year: "AÑO" };
  const periodCaptions = {
    all: "En todas tus sesiones",
    day: "En el día seleccionado",
    week: "En la semana seleccionada",
    month: "En el mes seleccionado",
    year: "En el año seleccionado"
  };
  elements.totalProfit.textContent = money(total, currency);
  elements.totalProfit.className = `stat-value ${total > 0 ? "profit positive" : total < 0 ? "profit negative" : ""}`;
  elements.totalHands.textContent = profileHands.length.toLocaleString("es-AR");
  elements.averageProfit.textContent = money(validProfits.length ? total / validProfits.length : 0, currency);
  elements.chartTotal.textContent = money(total, currency);
  elements.chartPeriodTag.textContent = periodLabels[period] || "GLOBAL";
  elements.profitPeriodCaption.textContent = periodCaptions[period] || periodCaptions.all;
  renderChart(profileHands);
  const hands = getVisibleHands(profileHands);
  elements.handCount.textContent = `${profileHands.length} ${profileHands.length === 1 ? "mano" : "manos"}`;
  elements.showingCount.textContent = `Mostrando ${hands.length} ${hands.length === 1 ? "mano" : "manos"}`;
  elements.emptyState.hidden = hands.length > 0;
  if (period !== "all" && !hands.length) {
    document.querySelector("#empty-state-title").textContent = "No hay manos en este período";
    document.querySelector("#empty-state-copy").textContent = "Probá elegir otra fecha o un período más amplio.";
  } else {
    document.querySelector("#empty-state-title").textContent = "Todavía no hay manos";
    document.querySelector("#empty-state-copy").textContent = "Importa un historial de GGPoker para empezar a explorar tus sesiones.";
  }
  elements.handsBody.innerHTML = hands.map(hand => {
    const profitClass = hand.profit === null ? "neutral" : hand.profit > 0 ? "positive" : hand.profit < 0 ? "negative" : "neutral";
    return `<tr data-hand-id="${escapeHtml(hand.id)}" tabindex="0" aria-label="Ver mano ${escapeHtml(hand.id)}">
      <td><span class="hand-id">#${escapeHtml(hand.id.slice(0, 14))}</span><span class="hand-sub">${escapeHtml(hand.ownerName || "Miembro")} · ${escapeHtml(hand.hero || "Hero no identificado")}</span></td>
      <td class="date-cell">${escapeHtml(formatDate(hand.date))}</td>
      <td><div class="table-cell">${escapeHtml(hand.table)}</div><div class="stakes">${escapeHtml(hand.stakes)}</div></td>
      <td>${boardMarkup(hand)}</td>
      <td><span class="profit ${profitClass}">${money(hand.profit, hand.currency)}</span></td><td class="row-arrow">›</td>
    </tr>`;
  }).join("");
  elements.clear.hidden = !state.hands.some(hand => hand.ownerId === state.user.id);
}

function expandPreflopRange(range) {
  const hands = new Set();
  for (const token of range.split(",").map(hand => hand.trim())) {
    const pairPlus = token.match(/^([AKQJT98765432])\1\+$/);
    if (pairPlus) {
      const minimumRank = PREFLOP_RANKS.indexOf(pairPlus[1]);
      for (let rankIndex = 0; rankIndex <= minimumRank; rankIndex++) {
        hands.add(`${PREFLOP_RANKS[rankIndex]}${PREFLOP_RANKS[rankIndex]}`);
      }
      continue;
    }

    const plus = token.match(/^([AKQJT98765432])([AKQJT98765432])([so])\+$/);
    if (plus) {
      const firstRank = PREFLOP_RANKS.indexOf(plus[1]);
      const minimumKicker = PREFLOP_RANKS.indexOf(plus[2]);
      for (let kicker = firstRank + 1; kicker <= minimumKicker; kicker++) {
        hands.add(`${plus[1]}${PREFLOP_RANKS[kicker]}${plus[3]}`);
      }
      continue;
    }

    if (/^[AKQJT98765432]{2}[so]$/.test(token)) hands.add(token);
  }
  return hands;
}

function renderPreflopChart() {
  const position = state.preflopPosition;
  const openHands = expandPreflopRange(PREFLOP_RANGES[position]);
  elements.preflopTabs.querySelectorAll("[data-position]").forEach(button => {
    const isSelected = button.dataset.position === position;
    button.classList.toggle("active", isSelected);
    button.setAttribute("aria-pressed", String(isSelected));
  });
  elements.preflopChartTitle.textContent = `${position} · 100bb`;
  elements.preflopGrid.setAttribute("aria-label", `Manos iniciales para abrir desde ${position} con 100 ciegas grandes`);
  elements.preflopGrid.innerHTML = PREFLOP_RANKS.map((rowRank, rowIndex) => `
    <div class="preflop-grid-row" role="row">${PREFLOP_RANKS.map((columnRank, columnIndex) => {
      const hand = rowIndex === columnIndex
        ? `${rowRank}${columnRank}`
        : `${rowRank}${columnRank}${rowIndex < columnIndex ? "s" : "o"}`;
      const isOpen = openHands.has(hand);
      const handType = rowIndex === columnIndex ? "pareja" : rowIndex < columnIndex ? "suited" : "offsuit";
      return `<div class="preflop-cell${isOpen ? " open-range" : ""}" role="gridcell" aria-label="${hand} ${handType}: ${isOpen ? "abrir" : "foldear"}">${hand}</div>`;
    }).join("")}</div>`).join("");
  const comboCount = [...openHands].reduce((count, hand) => count + (hand.endsWith("s") ? 4 : hand.endsWith("o") ? 12 : 6), 0);
  elements.preflopRangeCount.textContent = `≈ ${(comboCount / 1326 * 100).toFixed(0)}% de las combinaciones`;
}

function renderChart(hands) {
  const ordered = hands
    .filter(hand => Number.isFinite(hand.profit))
    .sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));
  const cumulative = [0];
  for (const hand of ordered) cumulative.push(cumulative[cumulative.length - 1] + hand.profit);
  const minimum = Math.min(...cumulative);
  const maximum = Math.max(...cumulative);
  const span = maximum - minimum;
  const points = cumulative.map((value, index) => {
    const x = cumulative.length === 1 ? 0 : (index / (cumulative.length - 1)) * 250;
    const y = span === 0 ? 30 : 5 + ((maximum - value) / span) * 44;
    return [x, y];
  });
  const line = points.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const fill = `${line} L250 56 L0 56 Z`;
  document.querySelector("#chart-line").setAttribute("d", line);
  document.querySelector("#chart-fill").setAttribute("d", fill);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const isDark = theme === "dark";
  elements.themeIcon.textContent = isDark ? "☀" : "☾";
  elements.themeToggle.setAttribute("aria-pressed", String(isDark));
  elements.themeToggle.setAttribute("aria-label", isDark ? "Activar modo claro" : "Activar modo oscuro");
  elements.themeToggle.title = isDark ? "Activar modo claro" : "Activar modo oscuro";
  document.querySelector('meta[name="theme-color"]').content = isDark ? "#101b19" : "#ffffff";
}

function initializeTheme() {
  try {
    applyTheme(localStorage.getItem(THEME_STORAGE_KEY) === "dark" ? "dark" : "light");
  } catch (error) {
    console.error("No se pudo leer la preferencia de tema.", error);
    applyTheme("light");
    showToast("No se pudo cargar la preferencia de tema guardada.");
  }
}

function scheduleBeaver() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  setTimeout(() => {
    if (document.visibilityState !== "visible") {
      scheduleBeaver();
      return;
    }
    elements.beaver.classList.add("crossing");
  }, 45_000 + Math.random() * 75_000);
}

function showHand(hand) {
  state.selected = hand;
  state.selectedActionIndex = -1;
  const players = Array.isArray(hand.players) ? [...hand.players] : [];
  for (const action of hand.actions) {
    if (!players.some(player => player.name === action.player)) {
      players.push({ seat: players.length + 1, name: action.player, stack: null, position: "" });
    }
  }
  if (hand.hero && !players.some(player => player.name === hand.hero)) {
    players.push({ seat: players.length + 1, name: hand.hero, stack: null, position: "" });
  }
  state.replayPlayers = players.sort((a, b) => a.seat - b.seat);
  elements.dialogContent.innerHTML = `
    <div class="replay-heading">
      <div><h2 class="dialog-title">Mano #${escapeHtml(hand.id)}</h2><div class="dialog-meta">${escapeHtml(hand.table)} · ${escapeHtml(hand.stakes)} · ${escapeHtml(formatDate(hand.date))}</div></div>
      <div class="replay-result"><span>Resultado neto${hand.hero ? ` · ${escapeHtml(hand.hero)}` : ""}</span><strong class="profit ${hand.profit > 0 ? "positive" : hand.profit < 0 ? "negative" : "neutral"}">${money(hand.profit, hand.currency)}</strong></div>
    </div>
    <div class="replay-layout">
      <section class="replay-stage" aria-label="Mesa de poker">
        <div class="poker-table">
          <div class="table-rail"><div class="replay-pot" id="replay-pot"></div><div class="replay-board" id="board-view"></div><div class="replay-seats" id="replay-seats"></div></div>
        </div>
        <div class="replay-now"><span class="replay-street" id="replay-street"></span><span id="replay-current"></span></div>
      </section>
      <aside class="replay-sidebar" aria-label="Controles y acciones de la mano">
        <div class="replay-progress"><span id="step-counter"></span><span id="step-street"></span></div>
        <div class="replay-controls"><button class="replay-button" id="previous-action" type="button">← Anterior</button><button class="replay-button replay-button-next" id="next-action" type="button">Siguiente →</button></div>
        <div class="replay-action-title"><span>ACCIONES DE LA MANO</span><button class="replay-sound-toggle" id="toggle-replay-sound" type="button" aria-label="Silenciar sonido de fichas" aria-pressed="true" title="Silenciar sonido de fichas">🔊</button></div>
        <div class="replay-history" id="replay-history"></div>
      </aside>
    </div>`;
  document.querySelector("#previous-action").addEventListener("click", () => renderReplayStep(state.selectedActionIndex - 1, true));
  document.querySelector("#next-action").addEventListener("click", () => renderReplayStep(state.selectedActionIndex + 1, true));
  document.querySelector("#toggle-replay-sound").addEventListener("click", event => {
    state.soundEnabled = !state.soundEnabled;
    event.currentTarget.textContent = state.soundEnabled ? "🔊" : "🔇";
    event.currentTarget.setAttribute("aria-pressed", String(state.soundEnabled));
    event.currentTarget.setAttribute("aria-label", state.soundEnabled ? "Silenciar sonido de fichas" : "Activar sonido de fichas");
    event.currentTarget.title = state.soundEnabled ? "Silenciar sonido de fichas" : "Activar sonido de fichas";
  });
  document.querySelector("#replay-history").addEventListener("click", event => {
    const action = event.target.closest("[data-action-index]");
    if (action) renderReplayStep(Number(action.dataset.actionIndex), true);
  });
  document.querySelector("#replay-history").innerHTML = hand.actions.length
    ? hand.actions.map((item, actionIndex) => `<button type="button" class="replay-action upcoming-action" data-action-index="${actionIndex}">
        <span class="action-number">${actionIndex + 1}</span><span class="action-detail"><strong>${escapeHtml(item.player)}</strong><span>${escapeHtml(item.action)}</span></span><span class="action-street">${escapeHtml(item.street)}</span>
      </button>`).join("")
    : `<div class="replay-no-actions">El historial no incluye acciones para reproducir.</div>`;
  elements.dialog.addEventListener("keydown", handleReplayKeydown);
  renderReplayStep(-1);
  elements.dialog.showModal();
}

function handleReplayKeydown(event) {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  renderReplayStep(state.selectedActionIndex + (event.key === "ArrowRight" ? 1 : -1), true);
}

function getActionContribution(action) {
  return /^(?:posts|calls|bets|raises|is all-in|is all in)\b/i.test(action.action)
    ? action.contribution ?? action.amount ?? 0
    : 0;
}

function getActionPayout(action) {
  return action.payout ?? (/^collected\b/i.test(action.action) ? action.amount || 0 : 0);
}

function getStreetContributions(actionsThroughStep, street) {
  const contributions = new Map();
  for (const action of actionsThroughStep) {
    if (action.street !== street) continue;
    const amount = getActionContribution(action);
    if (amount <= 0) continue;
    const contribution = contributions.get(action.player) || { amount: 0, lastAction: action };
    contribution.amount += amount;
    contribution.lastAction = action;
    contributions.set(action.player, contribution);
  }
  return contributions;
}

function getActionVerb(action) {
  return action?.action.match(/^(posts|calls|bets|raises|is all-in|is all in|checks|folds|shows|mucks|collected)\b/i)?.[1].toLowerCase() || "";
}

function getActionLabel(action) {
  const labels = {
    posts: "POST",
    calls: "CALL",
    bets: "BET",
    raises: "RAISE",
    "is all-in": "ALL-IN",
    "is all in": "ALL-IN",
    checks: "CHECK",
    folds: "FOLD",
    shows: "SHOW",
    mucks: "MUCK",
    collected: "WON"
  };
  return labels[getActionVerb(action)] || action?.action || "";
}

function getChipType(action) {
  const verb = getActionVerb(action);
  if (verb === "raises" || verb.startsWith("is all")) return "raise-chips";
  if (verb === "bets") return "bet-chips";
  if (verb === "calls") return "call-chips";
  return "blind-chips";
}

async function playChipSound(action, actionsThroughStep) {
  if (!state.soundEnabled) return;
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) {
    showToast("Este navegador no admite el sonido de fichas.");
    return;
  }

  try {
    if (!state.audioContext || state.audioContext.state === "closed") {
      state.audioContext = new AudioContextConstructor();
    }
    const context = state.audioContext;
    if (context.state === "suspended") await context.resume();

    const isRaise = /^raises\b/i.test(action.action);
    const raiseCount = actionsThroughStep.filter(item => /^raises\b/i.test(item.action)).length;
    const clickCount = isRaise ? Math.min(7, 3 + raiseCount) : 2;
    const volume = isRaise ? Math.min(0.09, 0.052 + (raiseCount - 1) * 0.008) : 0.03;

    for (let clickIndex = 0; clickIndex < clickCount; clickIndex++) {
      const startAt = context.currentTime + clickIndex * 0.058;
      const sampleCount = Math.floor(context.sampleRate * 0.045);
      const buffer = context.createBuffer(1, sampleCount, context.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let sampleIndex = 0; sampleIndex < sampleCount; sampleIndex++) {
        samples[sampleIndex] = (Math.random() * 2 - 1) * (1 - sampleIndex / sampleCount);
      }

      const noise = context.createBufferSource();
      noise.buffer = buffer;
      const filter = context.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.value = 1050 + Math.random() * 450;
      const noiseEnvelope = context.createGain();
      noiseEnvelope.gain.setValueAtTime(volume, startAt);
      noiseEnvelope.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.045);
      noise.connect(filter).connect(noiseEnvelope).connect(context.destination);
      noise.start(startAt);
      noise.stop(startAt + 0.05);

      const tone = context.createOscillator();
      tone.type = "triangle";
      tone.frequency.setValueAtTime(1500 + Math.random() * 500, startAt);
      tone.frequency.exponentialRampToValueAtTime(520, startAt + 0.045);
      const toneEnvelope = context.createGain();
      toneEnvelope.gain.setValueAtTime(volume * 0.55, startAt);
      toneEnvelope.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.045);
      tone.connect(toneEnvelope).connect(context.destination);
      tone.start(startAt);
      tone.stop(startAt + 0.05);
    }
  } catch (error) {
    console.error("No se pudo reproducir el sonido de fichas.", error);
    showToast("No se pudo reproducir el sonido de fichas.");
  }
}

function renderReplayStep(index, playSound = false) {
  if (!state.selected) return;
  const hand = state.selected;
  const actions = hand.actions || [];
  state.selectedActionIndex = Math.max(-1, Math.min(index, actions.length - 1));
  const action = actions[state.selectedActionIndex];
  const street = action?.street || "Preflop";
  const actionsThroughStep = actions.slice(0, state.selectedActionIndex + 1);
  if (playSound && action && /^(?:bets|raises)\b/i.test(action.action)) {
    void playChipSound(action, actionsThroughStep);
  }
  const boardCounts = { Preflop: 0, FLOP: 3, TURN: 4, RIVER: 5, Showdown: 5 };
  const board = hand.boardCards || [];
  const visibleCount = Math.min(boardCounts[street] ?? 0, board.length);
  document.querySelector("#board-view").innerHTML = board.length
    ? Array.from({ length: 5 }, (_, cardIndex) => cardIndex < visibleCount ? cardMarkup(board[cardIndex]) : cardMarkup("??", "dim")).join("")
    : `<span class="cards-ellipsis">Board no disponible</span>`;
  const pot = state.selectedActionIndex === actions.length - 1 && hand.pot !== null
    ? hand.pot
    : actions.slice(0, state.selectedActionIndex + 1).reduce((sum, item) => sum + getActionContribution(item), 0);
  document.querySelector("#replay-pot").textContent = `POZO ${money(pot, hand.currency)}`;
  document.querySelector("#replay-street").textContent = street;
  document.querySelector("#replay-current").textContent = action
    ? `${action.player} — ${action.action}`
    : "Inicio de la mano";
  document.querySelector("#step-counter").textContent = `${state.selectedActionIndex + 1} / ${actions.length} acciones`;
  document.querySelector("#step-street").textContent = action ? street : "Preflop";
  document.querySelector("#previous-action").disabled = state.selectedActionIndex < 0;
  document.querySelector("#next-action").disabled = state.selectedActionIndex >= actions.length - 1;

  const revealedCards = new Map();
  actions.slice(0, state.selectedActionIndex + 1).forEach(item => {
    if (/^shows\b/i.test(item.action)) revealedCards.set(item.player, parseCards(item.action));
  });
  const heroCards = hand.holeCards || [];
  const heroIndex = Math.max(0, state.replayPlayers.findIndex(player => player.name === hand.hero));
  const streetContributions = getStreetContributions(actionsThroughStep, street);
  document.querySelector("#replay-seats").innerHTML = state.replayPlayers.map((player, playerIndex) => {
    const angle = (2 * Math.PI * (playerIndex - heroIndex) / Math.max(state.replayPlayers.length, 1)) + Math.PI / 2;
    const x = 50 + 43 * Math.cos(angle);
    const y = 50 + 39 * Math.sin(angle);
    const lastActionIndex = findLastPlayerAction(actions, player.name, state.selectedActionIndex);
    const lastAction = actions[lastActionIndex];
    const isHero = player.name === hand.hero;
    const isActing = action?.player === player.name;
    const contribution = isActing ? getActionContribution(action) : 0;
    const payout = isActing ? getActionPayout(action) : 0;
    const actionPlacement = y < 24 ? "south" : y > 76 ? "north" : x < 50 ? "east" : "west";
    const streetContribution = streetContributions.get(player.name);
    const chipCount = streetContribution
      ? Math.max(1, Math.min(5, Math.ceil(streetContribution.amount / (hand.bigBlind || streetContribution.amount))))
      : 0;
    const betStack = streetContribution
      ? `<div class="seat-bet-stack action-${actionPlacement} ${getChipType(streetContribution.lastAction)}" role="img" aria-label="${escapeHtml(player.name)} aportó ${money(streetContribution.amount, hand.currency)} esta calle">
          <span class="chip-stack" aria-hidden="true">${Array.from({ length: chipCount }, () => '<span class="poker-chip"></span>').join("")}</span>
          <span class="bet-stack-copy"><strong>${escapeHtml(getActionLabel(streetContribution.lastAction))}</strong><span>${money(streetContribution.amount, hand.currency)}</span></span>
        </div>`
      : "";
    const actionBadge = isActing && contribution <= 0
      ? `<div class="seat-current-action" aria-label="${escapeHtml(player.name)}: ${escapeHtml(action.action)}">
          <strong>${escapeHtml(getActionLabel(action))}</strong>${payout > 0 ? `<span>${money(payout, hand.currency)}</span>` : ""}
        </div>`
      : "";
    const holeCards = isHero ? heroCards : revealedCards.get(player.name) || [];
    const cards = holeCards.length
      ? holeCards.map(card => cardMarkup(card)).join("")
      : `${cardMarkup("??", "dim")}${cardMarkup("??", "dim")}`;
    const committed = actions.slice(0, state.selectedActionIndex + 1)
      .filter(item => item.player === player.name)
      .reduce((sum, item) => sum + getActionContribution(item) - getActionPayout(item), 0);
    const remaining = Number.isFinite(player.stack)
      ? money(player.stack - committed, hand.currency)
      : "Stack —";
    return `<div class="replay-seat${isHero ? " hero-seat" : ""}${isActing ? " active-seat" : ""}${/folds/i.test(lastAction?.action || "") ? " folded-seat" : ""}" style="--seat-x:${x.toFixed(1)}%;--seat-y:${y.toFixed(1)}%" data-player-index="${playerIndex}">
      <div class="seat-name">${escapeHtml(player.name)}${player.position ? `<span class="seat-position">${escapeHtml(player.position)}</span>` : ""}</div>
      <div class="seat-stack">${escapeHtml(remaining)}</div>
      <div class="seat-cards">${cards}</div>
      ${betStack}
      ${actionBadge}
      ${lastAction && !isActing && !streetContribution ? `<div class="seat-last-action">${escapeHtml(lastAction.action)}</div>` : ""}
    </div>`;
  }).join("");
  document.querySelectorAll(".replay-action").forEach((button, actionIndex) => {
    button.classList.toggle("selected-action", actionIndex === state.selectedActionIndex);
    button.classList.toggle("upcoming-action", actionIndex > state.selectedActionIndex);
  });
}

function findLastPlayerAction(actions, player, index) {
  for (let actionIndex = index; actionIndex >= 0; actionIndex--) {
    if (actions[actionIndex].player === player) return actionIndex;
  }
  return -1;
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("visible");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => elements.toast.classList.remove("visible"), 3600);
}

elements.file.addEventListener("change", event => importFiles([...event.target.files]));
elements.search.addEventListener("input", render);
elements.sort.addEventListener("change", render);
elements.periodFilter.addEventListener("change", () => {
  elements.periodDateWrap.hidden = elements.periodFilter.value === "all";
  render();
});
elements.periodDate.addEventListener("change", () => {
  if (!elements.periodDate.value && elements.periodFilter.value !== "all") {
    showToast("Elegí una fecha para filtrar el período.");
  }
  render();
});
elements.preflopTabs.addEventListener("click", event => {
  const button = event.target.closest("[data-position]");
  if (!button) return;
  state.preflopPosition = button.dataset.position;
  renderPreflopChart();
});
elements.themeToggle.addEventListener("click", () => {
  const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(nextTheme);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
  } catch (error) {
    console.error("No se pudo guardar la preferencia de tema.", error);
    showToast("El tema cambió, pero no se pudo guardar la preferencia.");
  }
});
elements.beaver.addEventListener("animationend", event => {
  if (event.animationName !== "beaver-cross") return;
  elements.beaver.classList.remove("crossing");
  scheduleBeaver();
});
const navLinks = [...document.querySelectorAll(".sidebar nav .nav-link")];
function updateActiveNavigation() {
  const activeSection = window.location.hash || "#sessions";
  navLinks.forEach(link => link.classList.toggle("active", link.hash === activeSection));
}
window.addEventListener("hashchange", updateActiveNavigation);
updateActiveNavigation();
elements.handsBody.addEventListener("click", event => {
  const row = event.target.closest("tr[data-hand-id]");
  const hand = row && state.hands.find(item => item.id === row.dataset.handId);
  if (hand) showHand(hand);
});
elements.handsBody.addEventListener("keydown", event => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    const hand = state.hands.find(item => item.id === event.target.dataset.handId);
    if (hand) showHand(hand);
  }
});
document.querySelector("#close-dialog").addEventListener("click", () => elements.dialog.close());
elements.dialog.addEventListener("close", () => elements.dialog.removeEventListener("keydown", handleReplayKeydown));
elements.dialog.addEventListener("click", event => {
  if (event.target === elements.dialog) elements.dialog.close();
});

initializeTheme();
elements.periodDate.value = getLocalDateValue(new Date());
renderPreflopChart();
scheduleBeaver();

initializeApp().catch(error => {
  console.error("No se pudo inicializar River.", error);
  showAccountScreen("auth");
  setMessage(elements.authMessage, error.message || "No se pudo conectar con el servicio.", true);
});
