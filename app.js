"use strict";

import { createClient } from "@supabase/supabase-js";

const LEGACY_STORAGE_KEY = "river-nlh-hands-v1";
const THEME_STORAGE_KEY = "river-nlh-theme-v1";
const PROFILE_AVATAR_BUCKET = "river-avatars";
const MAX_AVATAR_SIZE = 2 * 1024 * 1024;
const HAND_MARKERS = [
  { id: "study", label: "Para estudiar", shortLabel: "Estudiar" },
  { id: "bad_play", label: "Mal jugada", shortLabel: "Mal jugada" },
  { id: "good_play", label: "Bien jugada", shortLabel: "Bien jugada" }
];
const HANDS_PAGE_SIZE = 500;
const HANDS_UPLOAD_BATCH_SIZE = 200;
const AVATAR_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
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
  handUploads: [],
  localHands: loadHands(),
  selected: null,
  replayPlayers: [],
  replayActions: [],
  selectedActionIndex: -1,
  soundEnabled: true,
  audioContext: null,
  preflopPosition: "UTG",
  supabase: null,
  user: null,
  group: null,
  profiles: [],
  handAnnotations: [],
  selectedAnnotationHand: null,
  handAnnotationSaving: false,
  chatMessages: [],
  handNotes: [],
  chatHandKey: "",
  chatError: "",
  chatSending: false,
  selectedProfileId: null,
  profileEditing: false,
  profileSaving: false,
  handsChannel: null,
  handsRefreshTimer: null,
  aiAnalysisCache: new Map(),
  aiAnalyzingHandKey: null,
  authSubscription: null,
  authMode: "signin",
  workspaceLoading: false,
  toastTimer: null,
  sessionsChart: null,
  chartPoints: [],
  chartHoverIndex: null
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
  chatMessages: document.querySelector("#chat-messages"),
  chatForm: document.querySelector("#chat-form"),
  chatHand: document.querySelector("#chat-hand"),
  chatInput: document.querySelector("#chat-input"),
  chatSend: document.querySelector("#chat-send"),
  profilesGrid: document.querySelector("#profiles-grid"),
  profileDialog: document.querySelector("#profile-dialog"),
  profileDialogContent: document.querySelector("#profile-dialog-content"),
  profileDialogClose: document.querySelector("#close-profile-dialog"),
  invite: document.querySelector("#invite-button"),
  profileFilter: document.querySelector("#profile-filter"),
  themeToggle: document.querySelector("#theme-toggle"),
  themeIcon: document.querySelector("#theme-icon"),
  accountAvatar: document.querySelector("#account-avatar"),
  signout: document.querySelector("#signout-button"),
  migrate: document.querySelector("#migrate-button"),
  totalProfit: document.querySelector("#total-profit"),
  totalHands: document.querySelector("#total-hands"),
  bbPer100: document.querySelector("#bb-per-100"),
  bbPer100Hands: document.querySelector("#bb-per-100-hands"),
  sessionsChartLine: document.querySelector("#sessions-chart-line"),
  sessionsChartFill: document.querySelector("#sessions-chart-fill"),
  sessionsChartTotal: document.querySelector("#sessions-chart-total"),
  sessionsChartCaption: document.querySelector("#sessions-chart-caption"),
  sessionsChartStart: document.querySelector("#sessions-chart-start"),
  sessionsChartEnd: document.querySelector("#sessions-chart-end"),
  sessionsChartEmpty: document.querySelector("#sessions-chart-empty"),
  chartTotal: document.querySelector("#chart-total"),
  chartPeriodTag: document.querySelector("#chart-period-tag"),
  chartExpand: document.querySelector("#expand-sessions-chart"),
  chartDialog: document.querySelector("#sessions-chart-dialog"),
  chartDialogClose: document.querySelector("#close-sessions-chart"),
  chartDialogCaption: document.querySelector("#sessions-chart-dialog-caption"),
  chartDialogTotal: document.querySelector("#sessions-chart-dialog-total"),
  chartDialogStart: document.querySelector("#sessions-chart-dialog-start"),
  chartDialogEnd: document.querySelector("#sessions-chart-dialog-end"),
  chartLargeLine: document.querySelector("#sessions-chart-large-line"),
  chartLargeFill: document.querySelector("#sessions-chart-large-fill"),
  chartLargePlot: document.querySelector("#sessions-chart-large-plot"),
  chartInteraction: document.querySelector("#sessions-chart-interaction"),
  chartHoverMarker: document.querySelector("#sessions-chart-hover-marker"),
  chartHoverLine: document.querySelector("#sessions-chart-hover-line"),
  chartHoverDot: document.querySelector("#sessions-chart-hover-dot"),
  chartTooltip: document.querySelector("#sessions-chart-tooltip"),
  profitPeriodCaption: document.querySelector("#profit-period-caption"),
  handCount: document.querySelector("#hand-count"),
  showingCount: document.querySelector("#showing-count"),
  handsBody: document.querySelector("#hands-body"),
  handAnnotationDialog: document.querySelector("#hand-annotation-dialog"),
  handAnnotationClose: document.querySelector("#close-hand-annotation"),
  handAnnotationTitle: document.querySelector("#hand-annotation-title"),
  handAnnotationForm: document.querySelector("#hand-annotation-form"),
  handAnnotationText: document.querySelector("#hand-annotation-text"),
  handAnnotationStatus: document.querySelector("#hand-annotation-status"),
  handGroupNotes: document.querySelector("#hand-group-notes"),
  emptyState: document.querySelector("#empty-state"),
  search: document.querySelector("#search-input"),
  sort: document.querySelector("#sort-select"),
  periodFilter: document.querySelector("#period-filter"),
  tableSizeFilter: document.querySelector("#table-size-filter"),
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
  aiDialog: document.querySelector("#ai-analysis-dialog"),
  aiAnalysisTitle: document.querySelector("#ai-analysis-title"),
  aiAnalysisStatus: document.querySelector("#ai-analysis-status"),
  aiAnalysisResult: document.querySelector("#ai-analysis-result"),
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
  return getProfileById(userId)?.display_name || "Miembro";
}

function getProfileById(userId) {
  return state.profiles.find(profile => profile.id === userId) || null;
}

async function fetchGroupHands() {
  const rows = [];
  for (let offset = 0; ; offset += HANDS_PAGE_SIZE) {
    const { data, error } = await state.supabase
      .from("hands")
      .select("id, hand_key, owner_id, payload, created_at")
      .eq("group_id", state.group.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + HANDS_PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < HANDS_PAGE_SIZE) break;
  }
  const ownerRows = [];
  for (let offset = 0; ; offset += HANDS_PAGE_SIZE) {
    const { data, error } = await state.supabase
      .from("hand_owners")
      .select("hand_id, owner_id")
      .eq("group_id", state.group.id)
      .order("hand_id", { ascending: true })
      .order("owner_id", { ascending: true })
      .range(offset, offset + HANDS_PAGE_SIZE - 1);
    if (error) throw error;
    ownerRows.push(...data);
    if (data.length < HANDS_PAGE_SIZE) break;
  }
  const ownersByHand = new Map();
  for (const owner of ownerRows) {
    const owners = ownersByHand.get(owner.hand_id) || [];
    owners.push(owner.owner_id);
    ownersByHand.set(owner.hand_id, owners);
  }
  state.hands = rows.map(row => {
    const ownerIds = ownersByHand.get(row.id) || [row.owner_id];
    return {
      ...row.payload,
      id: row.hand_key,
      dbHandId: row.id,
      ownerIds,
      ownerNames: ownerIds.map(profileName)
    };
  });
  const uploadRows = [];
  for (let offset = 0; ; offset += HANDS_PAGE_SIZE) {
    const { data, error } = await state.supabase
      .from("hand_uploads")
      .select("hand_key, user_id, payload, created_at")
      .eq("group_id", state.group.id)
      .order("created_at", { ascending: false })
      .order("hand_key", { ascending: true })
      .range(offset, offset + HANDS_PAGE_SIZE - 1);
    if (error) throw error;
    uploadRows.push(...data);
    if (data.length < HANDS_PAGE_SIZE) break;
  }
  const dbHandIds = new Map(state.hands.map(hand => [hand.id, hand.dbHandId]));
  state.handUploads = uploadRows.map(row => ({
    ...row.payload,
    id: row.hand_key,
    dbHandId: dbHandIds.get(row.hand_key),
    uploadUserId: row.user_id,
    ownerIds: [row.user_id],
    ownerNames: [profileName(row.user_id)]
  }));
}

async function fetchGroupHandAnnotations() {
  const rows = [];
  for (let offset = 0; ; offset += HANDS_PAGE_SIZE) {
    const { data, error } = await state.supabase
      .from("hand_annotations")
      .select("group_id, hand_key, user_id, markers, note, updated_at")
      .eq("group_id", state.group.id)
      .order("hand_key", { ascending: true })
      .order("user_id", { ascending: true })
      .range(offset, offset + HANDS_PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < HANDS_PAGE_SIZE) break;
  }
  state.handAnnotations = rows.map(annotation => ({
    ...annotation,
    markers: Array.isArray(annotation.markers) ? annotation.markers : [],
    note: typeof annotation.note === "string" ? annotation.note : ""
  }));
}

async function fetchGroupHandNotes() {
  const { data, error } = await state.supabase
    .from("hand_notes")
    .select("id, hand_id, user_id, street, body, created_at, updated_at")
    .eq("group_id", state.group.id)
    .order("created_at", { ascending: true })
    .limit(5000);
  if (error) throw error;
  state.handNotes = data;
}

async function fetchGroupMessages() {
  const { data, error } = await state.supabase
    .from("chat_messages")
    .select("id, user_id, body, hand_key, created_at")
    .eq("group_id", state.group.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  state.chatMessages = data.reverse().map(message => ({
    ...message,
    ownerName: profileName(message.user_id)
  }));
  state.chatError = "";
}

async function fetchGroupProfiles() {
  const { data: members, error: membersError } = await state.supabase
    .from("group_members")
    .select("user_id")
    .eq("group_id", state.group.id);
  if (membersError) throw membersError;
  const { data: profiles, error: profilesError } = await state.supabase
    .from("profiles")
    .select("id, display_name, poker_name, avatar_path")
    .in("id", members.map(member => member.user_id));
  if (profilesError) throw profilesError;
  let avatarErrors = 0;
  const profilesWithAvatars = await Promise.all(profiles.map(async profile => {
    if (!profile.avatar_path) return { ...profile, avatarUrl: null };
    const { data: avatar, error: avatarError } = await state.supabase.storage
      .from(PROFILE_AVATAR_BUCKET)
      .createSignedUrl(profile.avatar_path, 3600);
    if (avatarError) {
      avatarErrors++;
      console.error(`No se pudo cargar el avatar del perfil ${profile.id}.`, avatarError);
      return { ...profile, avatarUrl: null };
    }
    return { ...profile, avatarUrl: avatar.signedUrl };
  }));
  if (avatarErrors) showToast("No se pudieron cargar algunas fotos de perfil.");
  state.profiles = profilesWithAvatars;
}

async function refreshGroupData() {
  await fetchGroupProfiles();
  await fetchGroupHands();
  await fetchGroupHandAnnotations();
  try {
    await fetchGroupHandNotes();
  } catch (error) {
    console.error("No se pudieron actualizar las notas de las manos.", error);
  }
  try {
    await fetchGroupMessages();
  } catch (error) {
    console.error("No se pudieron actualizar los mensajes del grupo.", error);
    state.chatError = "No se pudo actualizar el chat. Verificá la conexión e intentá recargar.";
  }
  render();
}

function scheduleGroupHandsRefresh() {
  clearTimeout(state.handsRefreshTimer);
  state.handsRefreshTimer = setTimeout(() => {
    state.handsRefreshTimer = null;
    if (!state.group) return;
    Promise.all([fetchGroupHands(), fetchGroupHandAnnotations()]).then(render).catch(error => {
      console.error("No se pudieron actualizar las manos del grupo.", error);
      showToast("No se pudieron actualizar las manos compartidas.");
    });
  }, 300);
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
    }, payload => {
      if (payload.eventType === "INSERT" && payload.new?.owner_id === state.user?.id) return;
      scheduleGroupHandsRefresh();
    })
    .on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "hand_owners",
      filter: `group_id=eq.${state.group.id}`
    }, payload => {
      if (payload.eventType === "INSERT" && payload.new?.owner_id === state.user?.id) return;
      scheduleGroupHandsRefresh();
    })
    .on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "hand_uploads",
      filter: `group_id=eq.${state.group.id}`
    }, payload => {
      if (payload.eventType === "INSERT" && payload.new?.user_id === state.user?.id) return;
      scheduleGroupHandsRefresh();
    })
    .on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "hand_annotations",
      filter: `group_id=eq.${state.group.id}`
    }, () => {
      scheduleGroupHandsRefresh();
    })
    .on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "hand_notes",
      filter: `group_id=eq.${state.group.id}`
    }, () => {
      fetchGroupHandNotes().then(() => {
        if (state.selected) renderHandNotes(state.selected, getReplayCurrentStreet());
      }).catch(error => {
        console.error("No se pudieron actualizar las notas de las manos.", error);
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
    .on("postgres_changes", {
      event: "INSERT",
      schema: "public",
      table: "chat_messages",
      filter: `group_id=eq.${state.group.id}`
    }, () => {
      fetchGroupMessages().then(renderChat).catch(error => {
        console.error("No se pudieron actualizar los mensajes del grupo.", error);
        state.chatError = "No se pudo actualizar el chat. Verificá la conexión e intentá recargar.";
        renderChat();
      });
    })
    .on("postgres_changes", {
      event: "UPDATE",
      schema: "public",
      table: "profiles"
    }, () => {
      fetchGroupProfiles().then(() => {
        render();
        const selectedProfile = state.profiles.find(profile => profile.id === state.selectedProfileId);
        if (selectedProfile && elements.profileDialog.open && !state.profileEditing) renderProfileDialog(selectedProfile);
      }).catch(error => {
        console.error("No se pudieron actualizar los perfiles del grupo.", error);
        showToast("No se pudieron actualizar los perfiles compartidos.");
      });
    })
    .subscribe(status => {
      if (status === "SUBSCRIBED") {
        scheduleGroupHandsRefresh();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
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
      state.handUploads = [];
      state.handAnnotations = [];
      state.chatMessages = [];
      state.handNotes = [];
      state.chatError = "";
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
    await fetchGroupHandAnnotations();
    try {
      await fetchGroupHandNotes();
    } catch (error) {
      console.error("No se pudieron cargar las notas de las manos.", error);
      state.handNotes = [];
    }
    try {
      await fetchGroupMessages();
    } catch (error) {
      console.error("No se pudo cargar el chat del grupo.", error);
      state.chatMessages = [];
      state.chatError = "El chat no está disponible. Verificá que se haya aplicado la migración de chat en Supabase.";
    }
    elements.groupLabel.textContent = group.name;
    elements.accountAvatar.textContent = (profileName(state.user.id)[0] || "R").toUpperCase();
    elements.migrate.hidden = state.localHands.length === 0;
    elements.migrate.textContent = `Sincronizar ${state.localHands.length} manos locales`;
    subscribeToGroup();
    setMessage(elements.groupMessage, "");
    showAccountScreen("app");
    render();
    renderChat(true);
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
      clearTimeout(state.handsRefreshTimer);
      state.handsRefreshTimer = null;
      state.user = null;
      state.group = null;
      state.profiles = [];
      state.hands = [];
      state.handUploads = [];
      state.handAnnotations = [];
      state.chatMessages = [];
      state.handNotes = [];
      state.chatHandKey = "";
      state.chatError = "";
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
  if (!hands.length) return { groupInserted: 0, attributed: 0 };
  let groupInserted = 0;
  let attributed = 0;
  for (let offset = 0; offset < hands.length; offset += HANDS_UPLOAD_BATCH_SIZE) {
    const batch = hands.slice(offset, offset + HANDS_UPLOAD_BATCH_SIZE);
    const uploadRows = batch.map(hand => ({
      group_id: state.group.id,
      hand_key: hand.id,
      user_id: state.user.id,
      payload: hand
    }));
    const rows = batch.map(hand => ({
      group_id: state.group.id,
      owner_id: state.user.id,
      hand_key: hand.id,
      payload: hand
    }));
    try {
      const { data, error } = await state.supabase
        .from("hands")
        .upsert(rows, { onConflict: "group_id,hand_key", ignoreDuplicates: true })
        .select("hand_key");
      if (error) throw error;
      groupInserted += data?.length || 0;
      const { data: savedHands, error: savedHandsError } = await state.supabase
        .from("hands")
        .select("id, hand_key")
        .eq("group_id", state.group.id)
        .in("hand_key", batch.map(hand => hand.id));
      if (savedHandsError) throw savedHandsError;
      if (savedHands.length !== batch.length) {
        throw new Error("No se pudieron localizar todas las manos para asociarlas a tu perfil.");
      }
      const handIds = new Map(savedHands.map(hand => [hand.hand_key, hand.id]));
      const ownershipRows = batch.map(hand => ({
        group_id: state.group.id,
        hand_id: handIds.get(hand.id),
        owner_id: state.user.id
      }));
      const { error: ownershipError } = await state.supabase
        .from("hand_owners")
        .upsert(ownershipRows, { onConflict: "group_id,hand_id,owner_id", ignoreDuplicates: true });
      if (ownershipError) throw ownershipError;
      const { data: newUploads, error: uploadError } = await state.supabase
        .from("hand_uploads")
        .upsert(uploadRows, { onConflict: "group_id,hand_key,user_id", ignoreDuplicates: true })
        .select("hand_key");
      if (uploadError) throw uploadError;
      attributed += newUploads?.length || 0;
      showToast(`Importando manos: ${Math.min(offset + batch.length, hands.length).toLocaleString("es-AR")} / ${hands.length.toLocaleString("es-AR")}`);
    } catch (error) {
      if (groupInserted || attributed) {
        try {
          await fetchGroupHands();
          render();
        } catch (refreshError) {
          console.error("No se pudo actualizar la lista después de una importación parcial.", refreshError);
        }
        throw new Error(`Importación parcial: ${attributed} manos se atribuyeron a tu perfil y ${groupInserted} se agregaron al grupo. ${error.message || "Falló un lote de carga."}`);
      }
      throw error;
    }
  }

  try {
    await fetchGroupHands();
    render();
  } catch (error) {
    console.error("Se guardaron manos, pero no se pudo actualizar la lista.", error);
    throw new Error(`Se atribuyeron ${attributed} manos a tu perfil, pero no se pudo actualizar la lista. Recargá la página. ${error.message || ""}`);
  }
  return { groupInserted, attributed };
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
    const { error } = await state.supabase.rpc("delete_my_hand_uploads", { target_group: state.group.id });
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

function calculateBbPer100(hands) {
  let bigBlindsWon = 0;
  let handsCounted = 0;
  for (const hand of hands) {
    if (!Number.isFinite(hand.profit) || !Number.isFinite(hand.bigBlind) || hand.bigBlind <= 0) continue;
    bigBlindsWon += hand.profit / hand.bigBlind;
    handsCounted++;
  }
  return {
    value: handsCounted ? bigBlindsWon / handsCounted * 100 : null,
    hands: handsCounted
  };
}

function formatBbPer100(value) {
  if (!Number.isFinite(value)) return "—";
  const formatted = new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Math.abs(value));
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${formatted} bb`;
}

function parseAmount(text) {
  const match = String(text).replace(/,/g, ".").match(/(?:[$€£]\s*)?(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : null;
}

function cleanPlayer(value) {
  return value.trim().replace(/^["']|["']$/g, "");
}

function parseCards(text) {
  const cardText = String(text).match(/\[([^\]]+)\]/)?.[1] || String(text);
  return [...cardText.matchAll(/(?:^|[^a-z0-9])((?:10|[2-9TJQKA])[shdc])(?=$|[^a-z0-9])/gi)]
    .map(match => {
      const card = match[1];
      return card[0].toUpperCase() === "1" ? `T${card.slice(-1).toLowerCase()}` : `${card.slice(0, -1).toUpperCase()}${card.slice(-1).toLowerCase()}`;
    });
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
  const maxPlayers = Number(block.match(/^Table[^\r\n]*?\b(\d+)\s*-\s*max\b/im)?.[1]);
  const players = [...block.matchAll(/^Seat\s+(\d+):\s+(.+?)\s+\((?:[$€£]\s*)?([\d]+(?:[.,]\d+)?)\s+in chips\)(.*)$/gim)]
    .map(match => ({
      seat: Number(match[1]),
      name: cleanPlayer(match[2]),
      stack: Number(match[3].replace(",", ".")),
      position: match[4].match(/\((button|small blind|big blind)\)/i)?.[1] || ""
    }));
  const buttonSeat = Number(block.match(/\bSeat\s+#(\d+)\s+is\s+(?:the\s+)?button\b/i)?.[1]);
  const buttonPlayer = players.find(player => player.seat === buttonSeat);
  if (buttonPlayer && !/button/i.test(buttonPlayer.position)) buttonPlayer.position = "button";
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
  for (const action of actions) {
    const player = players.find(item => normalizePlayerName(item.name) === normalizePlayerName(action.player));
    if (!player || player.position) continue;
    if (/^posts\s+(?:the\s+)?small blind\b/i.test(action.action)) player.position = "small blind";
    else if (/^posts\s+(?:the\s+)?big blind\b/i.test(action.action)) player.position = "big blind";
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
    maxPlayers: Number.isInteger(maxPlayers) && maxPlayers >= 2 ? maxPlayers : null,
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
  let unreadable = 0;
  try {
    for (const file of files) {
      const contents = /\.zip$/i.test(file.name) ? await readZip(file) : [await file.text()];
      for (const text of contents) {
        const blocks = handBlocks(text);
        seen += blocks.length;
        for (const block of blocks) {
          try {
            const hand = parseHand(block);
            if (hand?.id) imported.push(hand);
            else unreadable++;
          } catch (error) {
            unreadable++;
            console.error(`No se pudo interpretar un bloque del archivo ${file.name}.`, error);
          }
        }
      }
    }
    if (!seen) {
      showToast("No encontré manos reconocibles. Verifica que el archivo sea un historial de GGPoker.");
      return;
    }
    if (!imported.length) {
      showToast(`${seen.toLocaleString("es-AR")} bloques detectados, pero no se pudo interpretar ninguna mano.`);
      return;
    }
    const handsAlreadyInGroup = new Set(state.hands.map(hand => hand.id));
    const myUploads = new Set(state.handUploads
      .filter(hand => hand.uploadUserId === state.user.id)
      .map(hand => hand.id));
    const importedIds = new Set();
    const unique = [];
    let repeatedInFile = 0;
    let alreadyOwned = 0;
    let alreadyInGroup = 0;
    for (const hand of imported) {
      if (importedIds.has(hand.id)) {
        repeatedInFile++;
        continue;
      }
      importedIds.add(hand.id);
      if (myUploads.has(hand.id)) {
        alreadyOwned++;
        continue;
      }
      if (handsAlreadyInGroup.has(hand.id)) alreadyInGroup++;
      unique.push(hand);
    }
    if (!unique.length) {
      showToast(`${seen.toLocaleString("es-AR")} bloques detectados · 0 nuevas para tu perfil · ${alreadyOwned.toLocaleString("es-AR")} ya estaban en tu perfil · ${repeatedInFile.toLocaleString("es-AR")} repetidas en el archivo${unreadable ? ` · ${unreadable.toLocaleString("es-AR")} bloques no interpretados` : ""}.`);
      return;
    }
    const preview = [
      "Resumen de importación",
      `Bloques detectados: ${seen.toLocaleString("es-AR")}`,
      `Nuevas para tu perfil: ${unique.length.toLocaleString("es-AR")}`,
      `Ya compartidas en el grupo; guardaremos tu propia versión sin duplicar la lista general: ${alreadyInGroup.toLocaleString("es-AR")}`,
      `Nuevas para el grupo: ${(unique.length - alreadyInGroup).toLocaleString("es-AR")}`,
      `Ya atribuidas a tu perfil: ${alreadyOwned.toLocaleString("es-AR")}`,
      `Repetidas dentro del archivo: ${repeatedInFile.toLocaleString("es-AR")}`,
      ...(unreadable ? [`Bloques no interpretados: ${unreadable.toLocaleString("es-AR")}`] : []),
      "",
      `¿Sumar ${unique.length.toLocaleString("es-AR")} manos a tu perfil?`
    ].join("\n");
    if (!window.confirm(preview)) {
      showToast("Importación cancelada.");
      return;
    }
    const result = await uploadHands(unique);
    const unreadableSummary = unreadable ? ` · ${unreadable.toLocaleString("es-AR")} bloques no interpretados` : "";
    showToast(`${seen.toLocaleString("es-AR")} bloques detectados · ${result.attributed.toLocaleString("es-AR")} manos sumadas a tu perfil · ${result.groupInserted.toLocaleString("es-AR")} nuevas en el grupo · ${alreadyOwned.toLocaleString("es-AR")} ya estaban en tu perfil · ${repeatedInFile.toLocaleString("es-AR")} repetidas en el archivo${unreadableSummary}.`);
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
  return state.handUploads.filter(hand => hand.uploadUserId === profileId);
}

function findSelectedHand(handKey) {
  return getProfileHands().find(hand => hand.id === handKey) || null;
}

function getTableMaxPlayers(hand) {
  if (Number.isInteger(hand.maxPlayers) && hand.maxPlayers >= 2) return hand.maxPlayers;
  const tableSize = String(hand.table || "").match(/\b(\d+)\s*-\s*max\b/i);
  return tableSize ? Number(tableSize[1]) : null;
}

function updateTableSizeFilter(profileHands) {
  const selectedSize = elements.tableSizeFilter.value;
  const sizes = [...new Set(profileHands.map(getTableMaxPlayers).filter(Number.isInteger))].sort((a, b) => a - b);
  elements.tableSizeFilter.innerHTML = `<option value="all">Todas las mesas</option>${sizes
    .map(size => `<option value="${size}">${size}-max</option>`)
    .join("")}`;
  if (sizes.includes(Number(selectedSize))) elements.tableSizeFilter.value = selectedSize;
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
  const selectedSize = elements.tableSizeFilter.value;
  const filtered = profileHands.filter(hand => {
    if (selectedSize !== "all" && getTableMaxPlayers(hand) !== Number(selectedSize)) return false;
    return !query || [hand.id, hand.table, hand.hero, ...(hand.ownerNames || [])].some(value => String(value || "").toLowerCase().includes(query));
  });
  const sort = elements.sort.value;
  return filtered.sort((a, b) => {
    if (sort === "profit-desc") return (b.profit ?? -Infinity) - (a.profit ?? -Infinity);
    if (sort === "profit-asc") return (a.profit ?? Infinity) - (b.profit ?? Infinity);
    const dateA = a.date ? new Date(a.date).getTime() : 0;
    const dateB = b.date ? new Date(b.date).getTime() : 0;
    return sort === "date-asc" ? dateA - dateB : dateB - dateA;
  });
}

function getHandAnnotations(handKey) {
  return state.handAnnotations.filter(annotation => annotation.hand_key === handKey);
}

function getOwnHandAnnotation(handKey) {
  return getHandAnnotations(handKey).find(annotation => annotation.user_id === state.user?.id) || null;
}

function renderHandRowControls(hand) {
  const annotations = getHandAnnotations(hand.id);
  const own = annotations.find(annotation => annotation.user_id === state.user?.id);
  const notesCount = annotations.filter(annotation => annotation.note.trim()).length;
  const markerButtons = HAND_MARKERS.map(marker => {
    const ownActive = own?.markers.includes(marker.id) || false;
    const groupActive = annotations.some(annotation => annotation.markers.includes(marker.id));
    const title = ownActive
      ? `Quitar tu marcador: ${marker.label}`
      : groupActive
        ? `${marker.label} está marcado por alguien del grupo; clic para agregar el tuyo`
        : `Agregar marcador: ${marker.label}`;
    return `<button class="hand-marker${groupActive ? " group-marker-active" : ""}${ownActive ? " own-marker-active" : ""}" type="button" data-hand-key="${escapeHtml(hand.id)}" data-hand-marker="${marker.id}" aria-pressed="${ownActive}" title="${title}"${state.handAnnotationSaving ? " disabled" : ""}>${marker.shortLabel}</button>`;
  }).join("");
  const noteLabel = notesCount
    ? `Ver las ${notesCount} notas de esta mano`
    : "Agregar una nota a esta mano";
  return `<div class="hand-row-controls">
    <div class="hand-markers">${markerButtons}</div>
    <button class="hand-note-button" type="button" data-hand-note-key="${escapeHtml(hand.id)}" aria-label="${noteLabel}" title="${noteLabel}">✎${notesCount ? `<span>${notesCount}</span>` : ""}</button>
  </div>`;
}

function renderHandAnnotationDialog(hand) {
  state.selectedAnnotationHand = hand;
  const own = getOwnHandAnnotation(hand.id);
  elements.handAnnotationTitle.textContent = `Anotar mano #${hand.id}`;
  elements.handAnnotationText.value = own?.note || "";
  elements.handAnnotationForm.querySelectorAll('input[name="hand-marker"]').forEach(input => {
    input.checked = Boolean(own?.markers.includes(input.value));
  });
  elements.handAnnotationStatus.textContent = "";
  const annotations = getHandAnnotations(hand.id).filter(annotation => annotation.note.trim() || annotation.markers.length);
  elements.handGroupNotes.innerHTML = annotations.length
    ? annotations.map(annotation => {
      const markerLabels = annotation.markers
        .map(markerId => HAND_MARKERS.find(marker => marker.id === markerId)?.label)
        .filter(Boolean);
      return `<article class="hand-group-note">
        <div class="hand-group-note-author">${escapeHtml(profileName(annotation.user_id))}</div>
        ${markerLabels.length ? `<div class="hand-group-note-markers">${markerLabels.map(label => `<span>${escapeHtml(label)}</span>`).join("")}</div>` : ""}
        ${annotation.note.trim() ? `<p>${escapeHtml(annotation.note)}</p>` : ""}
      </article>`;
    }).join("")
    : `<p class="hand-group-notes-empty">Todavía no hay aportes para esta mano.</p>`;
  if (!elements.handAnnotationDialog.open) elements.handAnnotationDialog.showModal();
}

async function saveHandAnnotation(hand, markers, note, fromDialog = false) {
  if (state.handAnnotationSaving) return;
  if (!state.group || !state.user) {
    showToast("Iniciá sesión en un grupo para guardar marcadores y notas.");
    return;
  }
  const safeMarkers = HAND_MARKERS
    .filter(marker => markers.includes(marker.id))
    .map(marker => marker.id);
  const safeNote = String(note || "").trim();
  if (safeNote.length > 2000) {
    elements.handAnnotationStatus.textContent = "La nota no puede superar los 2000 caracteres.";
    return;
  }

  state.handAnnotationSaving = true;
  elements.handAnnotationForm.querySelectorAll("input, textarea, button[type='submit']").forEach(control => {
    control.disabled = true;
  });
  elements.handsBody.querySelectorAll("[data-hand-marker]").forEach(button => {
    button.disabled = true;
  });
  if (fromDialog) elements.handAnnotationStatus.textContent = "Guardando...";
  try {
    const existing = getOwnHandAnnotation(hand.id);
    if (!safeMarkers.length && !safeNote) {
      if (existing) {
        const { error } = await state.supabase
          .from("hand_annotations")
          .delete()
          .eq("group_id", state.group.id)
          .eq("hand_key", hand.id)
          .eq("user_id", state.user.id);
        if (error) throw error;
      }
    } else {
      const { error } = await state.supabase
        .from("hand_annotations")
        .upsert({
          group_id: state.group.id,
          hand_key: hand.id,
          user_id: state.user.id,
          markers: safeMarkers,
          note: safeNote,
          updated_at: new Date().toISOString()
        }, { onConflict: "group_id,hand_key,user_id" });
      if (error) throw error;
    }
    await fetchGroupHandAnnotations();
    render();
    if (elements.handAnnotationDialog.open && state.selectedAnnotationHand?.id === hand.id) {
      renderHandAnnotationDialog(hand);
      elements.handAnnotationStatus.textContent = "Guardado y compartido con el grupo.";
    } else {
      showToast("Marcador actualizado para el grupo.");
    }
  } catch (error) {
    console.error("No se pudo guardar la anotación de la mano.", error);
    const message = error instanceof Error ? error.message : "Error desconocido.";
    if (fromDialog) elements.handAnnotationStatus.textContent = `No se pudo guardar: ${message}`;
    showToast(`No se pudo guardar la anotación. ${message}`);
  } finally {
    state.handAnnotationSaving = false;
    elements.handAnnotationForm.querySelectorAll("input, textarea, button[type='submit']").forEach(control => {
      control.disabled = false;
    });
    elements.handsBody.querySelectorAll("[data-hand-marker]").forEach(button => {
      button.disabled = false;
    });
  }
}

function toggleHandMarker(handKey, markerId) {
  const hand = findSelectedHand(handKey);
  if (!hand || !HAND_MARKERS.some(marker => marker.id === markerId)) return;
  const own = getOwnHandAnnotation(handKey);
  const markers = new Set(own?.markers || []);
  if (markers.has(markerId)) markers.delete(markerId);
  else markers.add(markerId);
  void saveHandAnnotation(hand, [...markers], own?.note || "");
}

function render() {
  renderProfiles();
  const selectedProfileHands = getProfileHands();
  updateTableSizeFilter(selectedProfileHands);
  const profileHands = getPeriodHands(selectedProfileHands);
  const validProfits = profileHands.map(hand => hand.profit).filter(Number.isFinite);
  const total = validProfits.reduce((sum, value) => sum + value, 0);
  const currency = profileHands[0]?.currency || "$";
  const bbStats = calculateBbPer100(profileHands);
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
  elements.bbPer100.textContent = formatBbPer100(bbStats.value);
  elements.bbPer100.className = `stat-value ${bbStats.value > 0 ? "profit positive" : bbStats.value < 0 ? "profit negative" : ""}`;
  elements.bbPer100Hands.textContent = `${bbStats.hands.toLocaleString("es-AR")} manos válidas`;
  elements.chartTotal.textContent = money(total, currency);
  elements.chartPeriodTag.textContent = periodLabels[period] || "GLOBAL";
  elements.profitPeriodCaption.textContent = periodCaptions[period] || periodCaptions.all;
  renderChart(profileHands);
  renderSessionsChart(profileHands, currency, periodCaptions[period] || periodCaptions.all);
  const hands = getVisibleHands(profileHands);
  elements.handCount.textContent = `${profileHands.length} ${profileHands.length === 1 ? "mano" : "manos"}`;
  elements.showingCount.textContent = `Mostrando ${hands.length} ${hands.length === 1 ? "mano" : "manos"}`;
  elements.emptyState.hidden = hands.length > 0;
  if (period !== "all" && !hands.length) {
    document.querySelector("#empty-state-title").textContent = "No hay manos en este período";
    document.querySelector("#empty-state-copy").textContent = "Probá elegir otra fecha o un período más amplio.";
  } else if (!profileHands.length) {
    document.querySelector("#empty-state-title").textContent = "Este perfil todavía no tiene sus propias manos";
    document.querySelector("#empty-state-copy").textContent = "Importá el historial de este jugador para ver su resultado real. Las manos de otros perfiles no se cuentan aquí.";
  } else {
    document.querySelector("#empty-state-title").textContent = "Todavía no hay manos";
    document.querySelector("#empty-state-copy").textContent = "Importa un historial de GGPoker para empezar a explorar tus sesiones.";
  }
  elements.handsBody.innerHTML = hands.map(hand => {
    const profitClass = hand.profit === null ? "neutral" : hand.profit > 0 ? "positive" : hand.profit < 0 ? "negative" : "neutral";
    const profileId = elements.profileFilter.value;
    const ownerLabel = state.profiles.find(profile => profile.id === profileId)?.display_name || "Miembro";
    return `<tr data-hand-id="${escapeHtml(hand.id)}" tabindex="0" aria-label="Ver mano ${escapeHtml(hand.id)}">
      <td><span class="hand-id">#${escapeHtml(hand.id.slice(0, 14))}</span><span class="hand-sub">${escapeHtml(ownerLabel)} · ${escapeHtml(hand.hero || "Hero no identificado")}</span></td>
      <td class="date-cell">${escapeHtml(formatDate(hand.date))}</td>
      <td><div class="table-cell">${escapeHtml(hand.table)}</div><div class="stakes">${escapeHtml(hand.stakes)}</div></td>
      <td>${boardMarkup(hand)}</td>
      <td><span class="profit ${profitClass}">${money(hand.profit, hand.currency)}</span></td><td>${renderHandRowControls(hand)}</td>
    </tr>`;
  }).join("");
  elements.clear.hidden = !state.handUploads.some(hand => hand.uploadUserId === state.user.id)
    && !state.hands.some(hand => hand.ownerIds.includes(state.user.id));
  renderChat();
}

function renderChat(scrollToBottom = false) {
  const messagesElement = elements.chatMessages;
  const wasNearBottom = messagesElement.scrollHeight - messagesElement.clientHeight - messagesElement.scrollTop < 80;
  if (state.chatError) {
    messagesElement.innerHTML = `<p class="chat-status">${escapeHtml(state.chatError)}</p>`;
  } else if (!state.chatMessages.length) {
    messagesElement.innerHTML = `<p class="chat-status">Todavía no hay mensajes. ¡Arranquen la conversación!</p>`;
  } else {
    messagesElement.innerHTML = state.chatMessages.map(message => {
      const linkedHand = message.hand_key && findSelectedHand(message.hand_key);
      const handReference = message.hand_key
        ? linkedHand
          ? `<button class="chat-hand-link" type="button" data-chat-hand-id="${escapeHtml(message.hand_key)}">♠ Mano #${escapeHtml(message.hand_key.slice(0, 14))} · ${escapeHtml(linkedHand.table || "Abrir revisión")}</button>`
          : `<span class="chat-hand-missing">Mano #${escapeHtml(message.hand_key.slice(0, 14))}: elegí el perfil que la subió para verla</span>`
        : "";
      const timestamp = new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
        .format(new Date(message.created_at));
      const messageProfile = getProfileById(message.user_id);
      return `<article class="chat-message${message.user_id === state.user?.id ? " own-message" : ""}">
        <div class="chat-message-meta"><span class="chat-avatar" aria-hidden="true">${profileAvatarContent(messageProfile, "chat-avatar-image")}</span><strong>${escapeHtml(profileName(message.user_id))}</strong><time datetime="${escapeHtml(message.created_at)}">${escapeHtml(timestamp)}</time></div>
        ${message.body ? `<p class="chat-message-body">${escapeHtml(message.body)}</p>` : ""}
        ${handReference}
      </article>`;
    }).join("");
  }

  const profileHands = getProfileHands();
  const selectedHand = profileHands.find(hand => hand.id === state.chatHandKey);
  if (state.chatHandKey && !selectedHand) state.chatHandKey = "";
  elements.chatHand.innerHTML = `<option value="">Sin mano vinculada</option>${[...profileHands]
    .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
    .map(hand => `<option value="${escapeHtml(hand.id)}">#${escapeHtml(hand.id.slice(0, 14))} · ${escapeHtml(hand.table || "Mesa")}</option>`)
    .join("")}`;
  elements.chatHand.value = state.chatHandKey;
  elements.chatInput.disabled = Boolean(state.chatError);
  elements.chatHand.disabled = Boolean(state.chatError);
  elements.chatSend.disabled = Boolean(state.chatError) || state.chatSending;
  if (scrollToBottom || wasNearBottom) messagesElement.scrollTop = messagesElement.scrollHeight;
}

function normalizePlayerName(name) {
  return String(name || "").trim().toLowerCase();
}

function getPreflopPositionOrder(playerCount) {
  if (playerCount === 2) return ["BTN", "BB"];
  if (playerCount === 3) return ["BTN", "SB", "BB"];
  const earlyPositions = playerCount >= 4
    ? ["UTG", ...Array.from(
      { length: Math.max(0, playerCount - 6) },
      (_, index) => `UTG+${index + 1}`
    )]
    : [];
  return [
    ...earlyPositions,
    ...(playerCount >= 6 ? ["HJ"] : []),
    ...(playerCount >= 5 ? ["CO"] : []),
    "BTN",
    "SB",
    "BB"
  ];
}

function getPreflopActionPositions(hand, players) {
  const playerCount = players.length;
  const positionOrder = getPreflopPositionOrder(playerCount);
  if (positionOrder.length !== playerCount) return new Map();

  const seatedPlayers = new Set(players.map(player => normalizePlayerName(player.name)));
  const actionOrder = [];
  for (const action of hand.actions || []) {
    if (action.street !== "Preflop" || /^posts\b/i.test(action.action)) continue;
    const playerName = normalizePlayerName(action.player);
    if (!seatedPlayers.has(playerName) || actionOrder.includes(playerName)) continue;
    actionOrder.push(playerName);
  }
  if (actionOrder.length !== playerCount) return new Map();
  return new Map(actionOrder.map((playerName, index) => [playerName, positionOrder[index]]));
}

function getPlayerPosition(hand, playerName) {
  const players = [...(hand.players || [])].sort((a, b) => a.seat - b.seat);
  const buttonIndex = players.findIndex(player => /button/i.test(player.position || ""));
  const playerIndex = players.findIndex(player => normalizePlayerName(player.name) === playerName);
  const playerCount = players.length;
  if (playerIndex < 0 || playerCount < 2) return null;
  if (buttonIndex < 0) return getPreflopActionPositions(hand, players).get(playerName) || null;

  const earlyPositions = playerCount >= 4
    ? ["UTG", ...Array.from(
      { length: Math.max(0, playerCount - 6) },
      (_, index) => `UTG+${index + 1}`
    )]
    : [];
  const positionOrder = playerCount === 2
    ? ["BTN", "BB"]
    : ["BTN", "SB", "BB", ...earlyPositions, ...(playerCount >= 6 ? ["HJ"] : []), ...(playerCount >= 5 ? ["CO"] : [])];
  const smallBlindIndex = players.findIndex(player => /small blind/i.test(player.position || ""));
  const counterclockwise = smallBlindIndex === (buttonIndex - 1 + playerCount) % playerCount;
  const offset = (playerIndex - buttonIndex + playerCount) % playerCount;
  const positionIndex = counterclockwise ? (playerCount - offset) % playerCount : offset;
  return positionOrder[positionIndex] || null;
}

function getReplayPositionLabel(hand, player) {
  const inferredPosition = getPlayerPosition(hand, normalizePlayerName(player.name));
  if (inferredPosition) return inferredPosition;
  if (/button/i.test(player.position || "")) return "BTN";
  if (/small blind/i.test(player.position || "")) return "SB";
  if (/big blind/i.test(player.position || "")) return "BB";
  return null;
}

function getReplayPlayerLabel(hand, playerName) {
  if (normalizePlayerName(playerName) === normalizePlayerName(hand.hero)) return hand.hero || "Hero";
  const player = state.replayPlayers.find(item => normalizePlayerName(item.name) === normalizePlayerName(playerName));
  return player ? getReplayPositionLabel(hand, player) || "Rival" : "Rival";
}

function calculateProfileStats(profile) {
  const stats = {
    handsPlayed: 0,
    vpipHands: 0,
    pfrHands: 0,
    heroHands: 0,
    netProfit: 0,
    currency: "$",
    positionProfits: {},
    bbPer100: null,
    bbHands: 0
  };

  const uploadedHands = state.handUploads.filter(hand => hand.uploadUserId === profile.id);
  const bbStats = calculateBbPer100(uploadedHands);
  stats.bbPer100 = bbStats.value;
  stats.bbHands = bbStats.hands;
  for (const hand of uploadedHands) {
    const heroName = normalizePlayerName(hand.hero);
    if (!heroName) continue;
    const preflopActions = (hand.actions || []).filter(action =>
      action.street === "Preflop" && normalizePlayerName(action.player) === heroName
    );
    if (!preflopActions.length) continue;

    stats.handsPlayed++;
    if (preflopActions.some(action => /^(?:calls|bets|raises|is\s+all[\s-]in)\b/i.test(action.action))) {
      stats.vpipHands++;
    }
    if (preflopActions.some(action => /^raises\b/i.test(action.action))) stats.pfrHands++;

    if (!Number.isFinite(hand.profit)) continue;
    stats.heroHands++;
    stats.netProfit += hand.profit;
    stats.currency = hand.currency || stats.currency;
    const position = getPlayerPosition(hand, heroName);
    if (!position) continue;
    if (!stats.positionProfits[position]) stats.positionProfits[position] = { profit: 0, hands: 0 };
    stats.positionProfits[position].profit += hand.profit;
    stats.positionProfits[position].hands++;
  }
  return stats;
}

function getBestPosition(stats) {
  return Object.entries(stats.positionProfits)
    .sort((left, right) => right[1].profit - left[1].profit || left[0].localeCompare(right[0]))[0] || null;
}

function getWorstPosition(stats) {
  return Object.entries(stats.positionProfits)
    .sort((left, right) => left[1].profit - right[1].profit || left[0].localeCompare(right[0]))[0] || null;
}

function profileAvatarContent(profile, imageClass) {
  if (profile?.avatarUrl) {
    return `<img class="${imageClass}" src="${escapeHtml(profile.avatarUrl)}" alt="">`;
  }
  return escapeHtml((profile?.display_name || "?").trim().charAt(0).toUpperCase() || "?");
}

function getHeroProfile(hand) {
  const heroName = normalizePlayerName(hand.hero);
  const owners = state.profiles.filter(profile => hand.ownerIds?.includes(profile.id));
  const nickMatches = state.profiles.filter(profile =>
    profile.poker_name && normalizePlayerName(profile.poker_name) === heroName
  );
  const ownedNickMatch = nickMatches.find(profile => owners.some(owner => owner.id === profile.id));
  if (ownedNickMatch) return ownedNickMatch;
  if (nickMatches.length === 1) return nickMatches[0];
  if (owners.length === 1) return owners[0];
  return owners.find(profile => profile.id === elements.profileFilter.value) || null;
}

function profileMetric(label, value, detail = "") {
  return `<div class="profile-metric"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong>${detail ? `<small>${escapeHtml(detail)}</small>` : ""}</div>`;
}

function renderProfiles() {
  const selectedProfile = elements.profileFilter.value;
  elements.profileFilter.innerHTML = state.profiles
    .map(profile => `<option value="${escapeHtml(profile.id)}">${escapeHtml(profile.display_name)}</option>`)
    .join("");
  const defaultProfileId = state.profiles.some(profile => profile.id === state.user?.id)
    ? state.user.id
    : state.profiles[0]?.id || "";
  elements.profileFilter.value = state.profiles.some(profile => profile.id === selectedProfile)
    ? selectedProfile
    : defaultProfileId;
  const ownProfile = state.profiles.find(profile => profile.id === state.user?.id);
  if (ownProfile) elements.accountAvatar.innerHTML = profileAvatarContent(ownProfile, "avatar-image");
  elements.profilesGrid.innerHTML = state.profiles.length
    ? state.profiles.map(profile => {
      const stats = calculateProfileStats(profile);
      const bestPosition = getBestPosition(stats);
      const worstPosition = getWorstPosition(stats);
      const handsLabel = stats.handsPlayed.toLocaleString("es-AR");
      const vpip = stats.handsPlayed ? `${Math.round(stats.vpipHands / stats.handsPlayed * 100)}%` : "—";
      const pfr = stats.handsPlayed ? `${Math.round(stats.pfrHands / stats.handsPlayed * 100)}%` : "—";
      return `<button class="profile-card" type="button" role="listitem" data-profile-id="${escapeHtml(profile.id)}" aria-label="Ver perfil de ${escapeHtml(profile.display_name)}">
        <span class="profile-card-avatar">${profileAvatarContent(profile, "profile-card-image")}</span>
        <span class="profile-card-name">${escapeHtml(profile.display_name)}</span>
        <span class="profile-card-nick">${profile.poker_name ? `@${escapeHtml(profile.poker_name)}` : "Nick de GGPoker opcional"}</span>
        <span class="profile-card-stats">${handsLabel} manos · VPIP ${vpip} · PFR ${pfr}</span>
        <span class="profile-card-position">${bestPosition ? `Más ganadora: ${bestPosition[0]} · Menos ganadora: ${worstPosition[0]}` : "Posición: sin datos suficientes"}</span>
      </button>`;
    }).join("")
    : `<p class="profiles-empty">Todavía no hay perfiles para mostrar.</p>`;
}

function renderProfileDialog(profile) {
  if (!profile) return;
  state.selectedProfileId = profile.id;
  const stats = calculateProfileStats(profile);
  const bestPosition = getBestPosition(stats);
  const worstPosition = getWorstPosition(stats);
  const isOwnProfile = profile.id === state.user?.id;
  const heading = `<div class="profile-identity">
    <span class="profile-dialog-avatar">${profileAvatarContent(profile, "profile-dialog-image")}</span>
    <div><h2 class="dialog-title" id="profile-dialog-title">${escapeHtml(profile.display_name)}</h2>
      <p class="profile-poker-name">${profile.poker_name ? `GGPoker · @${escapeHtml(profile.poker_name)}` : "Nick de GGPoker opcional"}</p></div>
  </div>`;
  const metricCards = `<div class="profile-metrics">
    ${profileMetric("Manos analizadas", stats.handsPlayed.toLocaleString("es-AR"))}
    ${profileMetric("VPIP", stats.handsPlayed ? `${Math.round(stats.vpipHands / stats.handsPlayed * 100)}%` : "—", `${stats.vpipHands} manos voluntarias`)}
    ${profileMetric("PFR", stats.handsPlayed ? `${Math.round(stats.pfrHands / stats.handsPlayed * 100)}%` : "—", `${stats.pfrHands} manos con subida preflop`)}
    ${profileMetric("BB/100", formatBbPer100(stats.bbPer100), `${stats.bbHands.toLocaleString("es-AR")} manos con ciega grande identificada`)}
    ${profileMetric("Profit como Hero", money(stats.netProfit, stats.currency), `${stats.heroHands} manos propias`)}
    ${profileMetric("Posición más ganadora", bestPosition?.[0] || "—")}
    ${profileMetric("Posición menos ganadora", worstPosition?.[0] || "—")}
  </div>`;

  if (isOwnProfile && state.profileEditing) {
    elements.profileDialogContent.innerHTML = `${heading}
      <form class="profile-edit-form" id="profile-edit-form">
        <label class="account-field"><span>Nombre visible</span><input name="display_name" maxlength="40" required value="${escapeHtml(profile.display_name)}"></label>
        <label class="account-field"><span>Nick de GGPoker (opcional)</span><input name="poker_name" maxlength="64" value="${escapeHtml(profile.poker_name || "")}" placeholder="Solo para mostrarlo en tu perfil"></label>
        <label class="account-field"><span>Foto de perfil</span><input name="avatar" type="file" accept="image/jpeg,image/png,image/webp"><small id="profile-avatar-file-name">JPG, PNG o WebP · máximo 2 MB</small></label>
        ${profile.avatar_path ? `<label class="profile-remove-avatar"><input name="remove_avatar" type="checkbox"> Quitar la foto actual</label>` : ""}
        <div class="profile-form-actions"><button class="button button-primary" type="submit"${state.profileSaving ? " disabled" : ""}>${state.profileSaving ? "Guardando…" : "Guardar perfil"}</button><button class="button button-secondary" type="button" data-profile-action="cancel">Cancelar</button></div>
      </form>`;
    return;
  }

  elements.profileDialogContent.innerHTML = `${heading}${metricCards}
    <p class="profile-stats-note">VPIP, PFR, profit y posición se calculan sobre las manos subidas por este usuario, usando su propia versión del historial.</p>
    ${isOwnProfile ? `<button class="button button-primary profile-edit-button" type="button" data-profile-action="edit">Editar mi perfil</button>` : ""}`;
}

async function requestHandAnalysis(hand, button) {
  const cacheKey = `${state.group.id}:${hand.id}:${hand.uploadUserId || "group"}`;
  const cachedAnalysis = state.aiAnalysisCache.get(cacheKey);
  elements.aiAnalysisTitle.textContent = `Análisis de la mano #${hand.id}`;
  elements.aiAnalysisResult.hidden = false;
  elements.aiAnalysisStatus.hidden = true;
  if (cachedAnalysis) {
    elements.aiAnalysisResult.textContent = cachedAnalysis;
    button.textContent = "Ver análisis";
    elements.aiDialog.showModal();
    return;
  }
  if (state.aiAnalyzingHandKey) {
    showToast("Ya hay un análisis en curso.");
    return;
  }

  state.aiAnalyzingHandKey = cacheKey;
  button.disabled = true;
  button.textContent = "Analizando…";
  elements.aiAnalysisResult.hidden = true;
  elements.aiAnalysisStatus.hidden = false;
  elements.aiAnalysisStatus.textContent = "Analizando las decisiones de la mano…";
  elements.aiDialog.showModal();
  try {
    const { data, error } = await state.supabase.functions.invoke("analyze-hand", {
      body: { groupId: state.group.id, handKey: hand.id, ownerId: hand.uploadUserId || null }
    });
    if (error) throw error;
    if (typeof data?.analysis !== "string" || !data.analysis.trim()) {
      throw new Error("El servicio devolvió un análisis vacío. Inténtalo nuevamente.");
    }
    state.aiAnalysisCache.set(cacheKey, data.analysis);
    elements.aiAnalysisResult.textContent = data.analysis;
    elements.aiAnalysisResult.hidden = false;
    elements.aiAnalysisStatus.hidden = true;
    button.textContent = "Ver análisis";
  } catch (error) {
    console.error("No se pudo analizar la mano con IA.", error);
    elements.aiAnalysisStatus.textContent = `No se pudo completar el análisis: ${await getHandAnalysisErrorMessage(error)}`;
    button.textContent = "Reintentar análisis";
  } finally {
    state.aiAnalyzingHandKey = null;
    button.disabled = false;
  }
}

async function getHandAnalysisErrorMessage(error) {
  const context = error && typeof error === "object" && "context" in error ? error.context : null;
  if (context instanceof Response) {
    try {
      const body = await context.clone().json();
      if (typeof body?.error === "string") return body.error;
    } catch {
      return "El servicio devolvió un error que no se pudo interpretar.";
    }
  }
  return error instanceof Error ? error.message : "Verifica la configuración e inténtalo nuevamente.";
}

function openProfile(profileId) {
  const profile = state.profiles.find(item => item.id === profileId);
  if (!profile) {
    showToast("No se encontró ese perfil dentro del grupo.");
    return;
  }
  state.profileEditing = false;
  renderProfileDialog(profile);
  elements.profileDialog.showModal();
}

async function saveProfile(event) {
  event.preventDefault();
  const form = event.target;
  const ownProfile = state.profiles.find(profile => profile.id === state.user.id);
  if (!ownProfile) {
    showToast("No se encontró tu perfil para guardar los cambios.");
    return;
  }
  const avatarFile = form.elements.avatar.files[0] || null;
  if (avatarFile && !AVATAR_MIME_TYPES.includes(avatarFile.type)) {
    showToast("La foto debe ser JPG, PNG o WebP.");
    return;
  }
  if (avatarFile && avatarFile.size > MAX_AVATAR_SIZE) {
    showToast("La foto no puede superar los 2 MB.");
    return;
  }

  state.profileSaving = true;
  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  submitButton.textContent = "Guardando…";
  let uploadedPath = null;
  let profileSaved = false;
  let avatarLoadFailed = false;
  let avatarCleanupFailed = false;
  try {
    const removeAvatar = !avatarFile && Boolean(form.elements.remove_avatar?.checked);
    let avatarPath = removeAvatar ? null : ownProfile.avatar_path;
    if (avatarFile) {
      const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[avatarFile.type];
      uploadedPath = `${state.user.id}/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await state.supabase.storage
        .from(PROFILE_AVATAR_BUCKET)
        .upload(uploadedPath, avatarFile, { contentType: avatarFile.type, upsert: false });
      if (uploadError) throw uploadError;
      avatarPath = uploadedPath;
    }

    const displayName = form.elements.display_name.value.trim();
    const pokerName = form.elements.poker_name.value.trim() || null;
    const { data: updatedProfile, error: updateError } = await state.supabase
      .from("profiles")
      .update({ display_name: displayName, poker_name: pokerName, avatar_path: avatarPath })
      .eq("id", state.user.id)
      .select("id, display_name, poker_name, avatar_path")
      .single();
    if (updateError) throw updateError;
    profileSaved = true;
    state.profiles = state.profiles.map(profile => profile.id === state.user.id
      ? { ...profile, ...updatedProfile, avatarUrl: null }
      : profile);

    if (avatarPath) {
      const { data: avatar, error: avatarError } = await state.supabase.storage
        .from(PROFILE_AVATAR_BUCKET)
        .createSignedUrl(avatarPath, 3600);
      if (avatarError) {
        avatarLoadFailed = true;
        console.error("El perfil se guardó, pero no se pudo mostrar la foto.", avatarError);
        showToast("Perfil guardado, pero no se pudo cargar la foto.");
      } else {
        state.profiles = state.profiles.map(profile => profile.id === state.user.id ? { ...profile, avatarUrl: avatar.signedUrl } : profile);
      }
    }

    if (ownProfile.avatar_path && ownProfile.avatar_path !== avatarPath) {
      const { error: removeError } = await state.supabase.storage.from(PROFILE_AVATAR_BUCKET).remove([ownProfile.avatar_path]);
      if (removeError) {
        avatarCleanupFailed = true;
        console.error("No se pudo borrar el avatar anterior.", removeError);
      }
    }
    state.profileEditing = false;
    render();
    renderProfileDialog(state.profiles.find(profile => profile.id === state.user.id));
    if (avatarLoadFailed && avatarCleanupFailed) showToast("Perfil guardado; no se pudo cargar la nueva foto ni borrar la anterior.");
    else if (avatarLoadFailed) showToast("Perfil guardado, pero no se pudo cargar la foto.");
    else if (avatarCleanupFailed) showToast("Perfil guardado; no se pudo borrar la foto anterior.");
    else showToast("Perfil actualizado.");
  } catch (error) {
    console.error("No se pudo guardar el perfil.", error);
    if (uploadedPath && !profileSaved) {
      const { error: cleanupError } = await state.supabase.storage.from(PROFILE_AVATAR_BUCKET).remove([uploadedPath]);
      if (cleanupError) console.error("No se pudo limpiar el avatar que no quedó asociado al perfil.", cleanupError);
    }
    showToast(error.message || "No se pudo guardar el perfil.");
  } finally {
    state.profileSaving = false;
    if (form.isConnected) {
      submitButton.disabled = false;
      submitButton.textContent = "Guardar perfil";
    }
  }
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

function cumulativeProfitSeries(hands) {
  const ordered = hands
    .filter(hand => Number.isFinite(hand.profit))
    .sort((a, b) => {
      const dateA = a.date ? new Date(a.date).getTime() : Infinity;
      const dateB = b.date ? new Date(b.date).getTime() : Infinity;
      return (Number.isFinite(dateA) ? dateA : Infinity) - (Number.isFinite(dateB) ? dateB : Infinity);
    });
  const cumulative = [0];
  let minimum = 0;
  let maximum = 0;
  for (const hand of ordered) {
    const total = cumulative[cumulative.length - 1] + hand.profit;
    cumulative.push(total);
    minimum = Math.min(minimum, total);
    maximum = Math.max(maximum, total);
  }
  return { ordered, cumulative, minimum, maximum, total: cumulative[cumulative.length - 1] };
}

function setChartPaths(series, width, height, lineElement, fillElement) {
  if (!series.ordered.length) {
    lineElement.setAttribute("d", "");
    fillElement.setAttribute("d", "");
    return;
  }
  const points = getChartPoints(series, width, height);
  const line = points.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const fill = `${line} L${width} ${height} L0 ${height} Z`;
  lineElement.setAttribute("d", line);
  fillElement.setAttribute("d", fill);
}

function getChartPoints(series, width, height) {
  const { cumulative, minimum, maximum } = series;
  const span = maximum - minimum;
  return cumulative.map((value, index) => {
    const x = cumulative.length === 1 ? 0 : (index / (cumulative.length - 1)) * width;
    const y = span === 0 ? height / 2 : 5 + ((maximum - value) / span) * (height - 10);
    return [x, y];
  });
}

function renderChart(hands) {
  const series = cumulativeProfitSeries(hands);
  setChartPaths(
    series,
    250,
    56,
    document.querySelector("#chart-line"),
    document.querySelector("#chart-fill")
  );
}

function renderSessionsChart(hands, currency, periodCaption) {
  const series = cumulativeProfitSeries(hands);
  state.sessionsChart = { series, currency, periodCaption };
  if (elements.chartDialog.open) showSessionsChartDialog();
  elements.chartExpand.disabled = !series.ordered.length;
  setChartPaths(series, 800, 200, elements.sessionsChartLine, elements.sessionsChartFill);
  elements.sessionsChartTotal.textContent = money(series.total, currency);
  elements.sessionsChartCaption.textContent = periodCaption;
  elements.sessionsChartEmpty.hidden = series.ordered.length > 0;
  const dateFormatter = new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "short", year: "numeric" });
  const firstDatedHand = series.ordered.find(hand => hand.date && Number.isFinite(new Date(hand.date).getTime()));
  const lastDatedHand = [...series.ordered].reverse().find(hand => hand.date && Number.isFinite(new Date(hand.date).getTime()));
  elements.sessionsChartStart.textContent = firstDatedHand
    ? dateFormatter.format(new Date(firstDatedHand.date))
    : "";
  elements.sessionsChartEnd.textContent = lastDatedHand && lastDatedHand !== firstDatedHand
    ? dateFormatter.format(new Date(lastDatedHand.date))
    : "";
}

function showSessionsChartDialog() {
  const chart = state.sessionsChart;
  if (!chart) return;
  state.chartPoints = getChartPoints(chart.series, 1000, 300);
  setChartPaths(chart.series, 1000, 300, elements.chartLargeLine, elements.chartLargeFill);
  elements.chartDialogCaption.textContent = chart.periodCaption;
  elements.chartDialogTotal.textContent = money(chart.series.total, chart.currency);
  const dateFormatter = new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "short", year: "numeric" });
  const firstDatedHand = chart.series.ordered.find(hand => hand.date && Number.isFinite(new Date(hand.date).getTime()));
  const lastDatedHand = [...chart.series.ordered].reverse().find(hand => hand.date && Number.isFinite(new Date(hand.date).getTime()));
  elements.chartDialogStart.textContent = firstDatedHand ? dateFormatter.format(new Date(firstDatedHand.date)) : "";
  elements.chartDialogEnd.textContent = lastDatedHand && lastDatedHand !== firstDatedHand
    ? dateFormatter.format(new Date(lastDatedHand.date))
    : "";
  elements.chartTooltip.hidden = true;
  elements.chartHoverMarker.setAttribute("opacity", "0");
  state.chartHoverIndex = null;
  if (!elements.chartDialog.open) elements.chartDialog.showModal();
}

function showSessionsChartPoint(index) {
  const chart = state.sessionsChart;
  if (!chart?.series.ordered.length) return;
  const pointIndex = Math.max(0, Math.min(index, chart.series.ordered.length - 1));
  const [x, y] = state.chartPoints[pointIndex + 1];
  const hand = chart.series.ordered[pointIndex];
  const date = hand.date && Number.isFinite(new Date(hand.date).getTime())
    ? formatDate(hand.date)
    : "Fecha desconocida";
  const cumulativeProfit = chart.series.cumulative[pointIndex + 1];
  elements.chartHoverLine.setAttribute("x1", String(x));
  elements.chartHoverLine.setAttribute("x2", String(x));
  elements.chartHoverLine.setAttribute("y1", "0");
  elements.chartHoverLine.setAttribute("y2", "300");
  elements.chartHoverDot.setAttribute("cx", String(x));
  elements.chartHoverDot.setAttribute("cy", String(y));
  elements.chartHoverMarker.setAttribute("opacity", "1");
  elements.chartTooltip.innerHTML = `<span>${escapeHtml(date)}</span><strong>${escapeHtml(money(cumulativeProfit, chart.currency))}</strong>`;
  elements.chartTooltip.style.left = `${Math.max(14, Math.min(86, x / 10))}%`;
  elements.chartTooltip.style.top = `${Math.max(16, Math.min(88, y / 3))}%`;
  elements.chartTooltip.hidden = false;
  state.chartHoverIndex = pointIndex;
}

function handleSessionsChartPointer(event) {
  const chart = state.sessionsChart;
  if (!chart?.series.ordered.length) return;
  const plot = elements.chartLargePlot.getBoundingClientRect();
  const position = Math.max(0, Math.min(1, (event.clientX - plot.left) / plot.width));
  const index = Math.round(position * chart.series.ordered.length) - 1;
  showSessionsChartPoint(Math.max(0, Math.min(index, chart.series.ordered.length - 1)));
}

function handleSessionsChartKeydown(event) {
  const count = state.sessionsChart?.series.ordered.length || 0;
  if (!count) return;
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const current = state.chartHoverIndex ?? 0;
  const next = event.key === "Home"
    ? 0
    : event.key === "End"
      ? count - 1
      : Math.max(0, Math.min(count - 1, current + (event.key === "ArrowRight" ? 1 : -1)));
  showSessionsChartPoint(next);
}

function hideSessionsChartTooltip() {
  elements.chartTooltip.hidden = true;
  elements.chartHoverMarker.setAttribute("opacity", "0");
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
  state.replayActions = getReplayActions(hand);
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
      <div class="replay-heading-actions">
        <div class="replay-result"><span>Resultado neto${hand.hero ? ` · ${escapeHtml(hand.hero)}` : ""}</span><strong class="profit ${hand.profit > 0 ? "positive" : hand.profit < 0 ? "negative" : "neutral"}">${money(hand.profit, hand.currency)}</strong></div>
        <button class="button button-secondary analyze-hand-button" id="analyze-hand-button" type="button">Analizar mano con IA</button>
        <button class="button button-secondary share-hand-button" id="share-hand-button" type="button">Compartir en chat</button>
      </div>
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
        <section class="hand-notes-panel" aria-label="Notas de la calle">
          <div class="hand-notes-heading"><strong>Notas</strong><span id="hand-notes-street"></span></div>
          <div class="hand-notes-list" id="hand-notes-list"></div>
          <form class="hand-notes-form" id="hand-notes-form">
            <label class="sr-only" for="hand-note-body">Agregar nota a esta calle</label>
            <textarea id="hand-note-body" rows="2" maxlength="1000" placeholder="¿Qué habría que haber hecho?"></textarea>
            <button class="button button-primary" type="submit">Agregar nota</button>
          </form>
        </section>
        <div class="replay-action-title"><span>ACCIONES DE LA MANO</span><button class="replay-sound-toggle" id="toggle-replay-sound" type="button" aria-label="Silenciar sonido de fichas" aria-pressed="true" title="Silenciar sonido de fichas">🔊</button></div>
        <div class="replay-history" id="replay-history"></div>
      </aside>
    </div>`;
  document.querySelector("#analyze-hand-button").addEventListener("click", event => {
    requestHandAnalysis(hand, event.currentTarget);
  });
  document.querySelector("#share-hand-button").addEventListener("click", () => {
    state.chatHandKey = hand.id;
    renderChat();
    elements.dialog.close();
    if (window.location.hash !== "#chat") window.location.hash = "#chat";
    document.querySelector("#chat").scrollIntoView({ behavior: "smooth" });
    elements.chatInput.focus({ preventScroll: true });
  });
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
  document.querySelector("#hand-notes-form").addEventListener("submit", event => {
    event.preventDefault();
    void saveHandNote(hand);
  });
  document.querySelector("#hand-notes-list").addEventListener("click", event => {
    const button = event.target.closest("[data-delete-note-id]");
    if (button) void deleteHandNote(button.dataset.deleteNoteId);
  });
  document.querySelector("#replay-history").innerHTML = state.replayActions.length
    ? state.replayActions.map((item, actionIndex) => `<button type="button" class="replay-action upcoming-action" data-action-index="${actionIndex}">
        <span class="action-number">${actionIndex + 1}</span><span class="action-detail"><strong>${escapeHtml(getReplayPlayerLabel(hand, item.player))}</strong><span>${escapeHtml(item.action)}</span></span><span class="action-street">${escapeHtml(item.street)}</span>
      </button>`).join("")
    : `<div class="replay-no-actions">El historial no incluye acciones para reproducir.</div>`;
  elements.dialog.addEventListener("keydown", handleReplayKeydown);
  renderReplayStep(-1);
  elements.dialog.showModal();
}

function normalizeReplayStreet(street) {
  if (/^flop$/i.test(street)) return "Flop";
  if (/^turn$/i.test(street)) return "Turn";
  if (/^river$/i.test(street)) return "River";
  if (/^showdown$/i.test(street)) return "Showdown";
  return "Preflop";
}

function getReplayCurrentStreet() {
  if (!state.selected) return "Preflop";
  const actions = state.replayActions?.length
    ? state.replayActions
    : state.selected.actions || [];
  const action = actions[state.selectedActionIndex];
  return normalizeReplayStreet(action?.street || "Preflop");
}

function renderHandNotes(hand, street) {
  const normalizedStreet = normalizeReplayStreet(street);
  const streetElement = document.querySelector("#hand-notes-street");
  const listElement = document.querySelector("#hand-notes-list");
  if (!streetElement || !listElement) return;
  streetElement.textContent = normalizedStreet;

  const notes = state.handNotes.filter(note =>
    note.hand_id === hand.dbHandId && normalizeReplayStreet(note.street) === normalizedStreet
  );
  listElement.innerHTML = notes.length
    ? notes.map(note => {
      const timestamp = new Intl.DateTimeFormat("es-AR", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit"
      }).format(new Date(note.created_at));
      const ownNote = note.user_id === state.user?.id;
      return `<article class="hand-note">
        <div class="hand-note-meta"><strong>${escapeHtml(profileName(note.user_id))}</strong><time datetime="${escapeHtml(note.created_at)}">${escapeHtml(timestamp)}</time></div>
        <p>${escapeHtml(note.body)}</p>
        ${ownNote ? `<button class="hand-note-delete" type="button" data-delete-note-id="${escapeHtml(note.id)}" aria-label="Eliminar nota">Eliminar</button>` : ""}
      </article>`;
    }).join("")
    : `<div class="hand-notes-empty">Todavía no hay notas para ${escapeHtml(normalizedStreet)}.</div>`;
}

async function saveHandNote(hand) {
  const body = document.querySelector("#hand-note-body").value.trim();
  if (!body) {
    showToast("Escribí una nota antes de agregarla.");
    return;
  }
  if (!hand.dbHandId) {
    showToast("La mano todavía no está sincronizada.");
    return;
  }
  const submitButton = document.querySelector("#hand-notes-form button[type=\"submit\"]");
  submitButton.disabled = true;
  try {
    const { error } = await state.supabase
      .from("hand_notes")
      .insert({
        group_id: state.group.id,
        hand_id: hand.dbHandId,
        user_id: state.user.id,
        street: getReplayCurrentStreet(),
        body
      });
    if (error) throw error;
    document.querySelector("#hand-note-body").value = "";
    await fetchGroupHandNotes();
    renderHandNotes(hand, getReplayCurrentStreet());
  } catch (error) {
    console.error("No se pudo guardar la nota.", error);
    showToast("No se pudo guardar la nota.");
  } finally {
    submitButton.disabled = false;
  }
}

async function deleteHandNote(noteId) {
  try {
    const { error } = await state.supabase
      .from("hand_notes")
      .delete()
      .eq("id", noteId)
      .eq("user_id", state.user.id);
    if (error) throw error;
    await fetchGroupHandNotes();
    if (state.selected) renderHandNotes(state.selected, getReplayCurrentStreet());
  } catch (error) {
    console.error("No se pudo eliminar la nota.", error);
    showToast("No se pudo eliminar la nota.");
  }
}

function handleReplayKeydown(event) {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  renderReplayStep(state.selectedActionIndex + (event.key === "ArrowRight" ? 1 : -1), true);
}

function isAnteAction(action) {
  return /^posts\b/i.test(action.action) && /\bante\b/i.test(action.action);
}

function getReplayActions(hand) {
  return (hand.actions || []).filter(action => !isAnteAction(action));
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
    if (action.street !== street || isAnteAction(action)) continue;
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
  const allActions = hand.actions || [];
  const actions = state.replayActions;
  state.selectedActionIndex = Math.max(-1, Math.min(index, actions.length - 1));
  const action = actions[state.selectedActionIndex];
  const sourceActionIndex = action ? allActions.indexOf(action) : -1;
  const street = action?.street || "Preflop";
  const actionsThroughStep = allActions.slice(0, sourceActionIndex + 1);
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
    : actionsThroughStep.reduce((sum, item) => sum + getActionContribution(item), 0);
  document.querySelector("#replay-pot").textContent = `POZO ${money(pot, hand.currency)}`;
  document.querySelector("#replay-street").textContent = street;
  renderHandNotes(hand, street);
  document.querySelector("#replay-current").textContent = action
    ? `${getReplayPlayerLabel(hand, action.player)} — ${action.action}`
    : "Inicio de la mano";
  document.querySelector("#step-counter").textContent = `${state.selectedActionIndex + 1} / ${actions.length} acciones`;
  document.querySelector("#step-street").textContent = action ? street : "Preflop";
  document.querySelector("#previous-action").disabled = state.selectedActionIndex < 0;
  document.querySelector("#next-action").disabled = state.selectedActionIndex >= actions.length - 1;

  const revealedCards = new Map();
  actionsThroughStep.forEach(item => {
    if (/^shows\b/i.test(item.action)) revealedCards.set(item.player, parseCards(item.action));
  });
  const heroCards = hand.holeCards || [];
  const heroIndex = Math.max(0, state.replayPlayers.findIndex(player => player.name === hand.hero));
  const streetContributions = getStreetContributions(actionsThroughStep, street);
  document.querySelector("#replay-seats").innerHTML = state.replayPlayers.map((player, playerIndex) => {
    const angle = (2 * Math.PI * (playerIndex - heroIndex) / Math.max(state.replayPlayers.length, 1)) + Math.PI / 2;
    const x = 50 + 43 * Math.cos(angle);
    const y = 50 + 39 * Math.sin(angle);
    const lastActionIndex = findLastPlayerAction(allActions, player.name, sourceActionIndex);
    const lastAction = actions[lastActionIndex];
    const isHero = player.name === hand.hero;
    const positionLabel = getReplayPositionLabel(hand, player);
    const displayName = isHero ? player.name : positionLabel || "Rival";
    const heroProfile = isHero ? getHeroProfile(hand) : null;
    const isButton = positionLabel === "BTN" || /button/i.test(player.position || "");
    const isActing = action?.player === player.name;
    const contribution = isActing ? getActionContribution(action) : 0;
    const payout = isActing ? getActionPayout(action) : 0;
    const actionPlacement = y < 24 ? "south" : y > 76 ? "north" : x < 50 ? "east" : "west";
    const streetContribution = streetContributions.get(player.name);
    const chipCount = streetContribution
      ? Math.max(1, Math.min(5, Math.ceil(streetContribution.amount / (hand.bigBlind || streetContribution.amount))))
      : 0;
    const betStack = streetContribution
      ? `<div class="seat-bet-stack action-${actionPlacement} ${getChipType(streetContribution.lastAction)}" role="img" aria-label="${escapeHtml(displayName)} aportó ${money(streetContribution.amount, hand.currency)} esta calle">
          <span class="chip-stack" aria-hidden="true">${Array.from({ length: chipCount }, () => '<span class="poker-chip"></span>').join("")}</span>
          <span class="bet-stack-copy"><strong>${escapeHtml(getActionLabel(streetContribution.lastAction))}</strong><span>${money(streetContribution.amount, hand.currency)}</span></span>
        </div>`
      : "";
    const actionBadge = isActing && contribution <= 0
      ? `<div class="seat-current-action" aria-label="${escapeHtml(displayName)}: ${escapeHtml(action.action)}">
          <strong>${escapeHtml(getActionLabel(action))}</strong>${payout > 0 ? `<span>${money(payout, hand.currency)}</span>` : ""}
        </div>`
      : "";
    const holeCards = isHero ? heroCards : revealedCards.get(player.name) || [];
    const cards = holeCards.length
      ? holeCards.map(card => cardMarkup(card)).join("")
      : `${cardMarkup("??", "dim")}${cardMarkup("??", "dim")}`;
    const committed = actionsThroughStep
      .filter(item => item.player === player.name)
      .reduce((sum, item) => sum + getActionContribution(item) - getActionPayout(item), 0);
    const remaining = Number.isFinite(player.stack)
      ? money(player.stack - committed, hand.currency)
      : "Stack —";
    const heroAvatar = heroProfile
      ? `<span class="replay-hero-avatar" title="${escapeHtml(heroProfile.display_name)}">${profileAvatarContent(heroProfile, "replay-hero-avatar-image")}</span>`
      : "";
    return `<div class="replay-seat${isHero ? " hero-seat" : ""}${isActing ? " active-seat" : ""}${/folds/i.test(lastAction?.action || "") ? " folded-seat" : ""}" style="--seat-x:${x.toFixed(1)}%;--seat-y:${y.toFixed(1)}%" data-player-index="${playerIndex}">
      <div class="seat-heading">${heroAvatar}<div class="seat-name">${escapeHtml(displayName)}</div></div>
      ${isHero && positionLabel ? `<div class="seat-position">${escapeHtml(positionLabel)}</div>` : ""}
      ${isButton ? `<span class="seat-button" aria-label="Botón de dealer (BTN)" title="Botón de dealer (BTN)">D</span>` : ""}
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
    if (actions[actionIndex].player === player && !isAnteAction(actions[actionIndex])) return actionIndex;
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
elements.accountAvatar.addEventListener("click", () => openProfile(state.user?.id));
elements.profilesGrid.addEventListener("click", event => {
  const profileCard = event.target.closest("[data-profile-id]");
  if (profileCard) openProfile(profileCard.dataset.profileId);
});
elements.profileDialogClose.addEventListener("click", () => elements.profileDialog.close());
elements.profileDialog.addEventListener("click", event => {
  if (event.target === elements.profileDialog) elements.profileDialog.close();
});
elements.profileDialog.addEventListener("close", () => {
  state.profileEditing = false;
});
elements.profileDialogContent.addEventListener("click", event => {
  const action = event.target.closest("[data-profile-action]")?.dataset.profileAction;
  if (!action) return;
  if (action === "edit") {
    state.profileEditing = true;
  } else if (action === "cancel") {
    state.profileEditing = false;
  }
  const profile = state.profiles.find(item => item.id === state.selectedProfileId);
  if (profile) renderProfileDialog(profile);
});
elements.profileDialogContent.addEventListener("change", event => {
  if (event.target.name !== "avatar") return;
  const fileLabel = elements.profileDialogContent.querySelector("#profile-avatar-file-name");
  if (fileLabel && event.target.files[0]) fileLabel.textContent = event.target.files[0].name;
});
elements.profileDialogContent.addEventListener("submit", event => {
  if (event.target.id === "profile-edit-form") void saveProfile(event);
});
elements.chatHand.addEventListener("change", () => {
  state.chatHandKey = elements.chatHand.value;
});
elements.chatForm.addEventListener("submit", async event => {
  event.preventDefault();
  const body = elements.chatInput.value.trim();
  const handKey = state.chatHandKey || null;
  if (!body && !handKey) {
    showToast("Escribí un mensaje o vinculá una mano.");
    return;
  }
  if (!state.group || !state.user) {
    showToast("Iniciá sesión en un grupo para enviar mensajes.");
    return;
  }

  state.chatSending = true;
  renderChat();
  let inserted = false;
  try {
    const { error } = await state.supabase.from("chat_messages").insert({
      group_id: state.group.id,
      user_id: state.user.id,
      body,
      hand_key: handKey
    });
    if (error) throw error;
    inserted = true;
    elements.chatInput.value = "";
    state.chatHandKey = "";
    try {
      await fetchGroupMessages();
    } catch (error) {
      console.error("El mensaje se envió, pero no se pudo actualizar el chat.", error);
      state.chatError = "El mensaje se envió, pero no se pudo actualizar el chat. Recargá para verlo.";
    }
  } catch (error) {
    console.error("No se pudo enviar el mensaje del chat.", error);
    showToast(error.message || "No se pudo enviar el mensaje.");
  } finally {
    state.chatSending = false;
    renderChat(inserted);
  }
});
elements.chatInput.addEventListener("keydown", event => {
  if (event.key !== "Enter" || event.shiftKey) return;
  event.preventDefault();
  if (!elements.chatSend.disabled) elements.chatForm.requestSubmit();
});
elements.chatMessages.addEventListener("click", event => {
  const button = event.target.closest("[data-chat-hand-id]");
  if (!button) return;
  const hand = findSelectedHand(button.dataset.chatHandId);
  if (hand) showHand(hand);
  else showToast("Esa mano ya no está disponible en el grupo.");
});
elements.search.addEventListener("input", render);
elements.sort.addEventListener("change", render);
elements.tableSizeFilter.addEventListener("change", render);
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
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && state.group) scheduleGroupHandsRefresh();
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
  const marker = event.target.closest("[data-hand-marker]");
  if (marker) {
    event.stopPropagation();
    toggleHandMarker(marker.dataset.handKey, marker.dataset.handMarker);
    return;
  }
  const noteButton = event.target.closest("[data-hand-note-key]");
  if (noteButton) {
    event.stopPropagation();
    const hand = findSelectedHand(noteButton.dataset.handNoteKey);
    if (hand) renderHandAnnotationDialog(hand);
    return;
  }
  const row = event.target.closest("tr[data-hand-id]");
  const hand = row && findSelectedHand(row.dataset.handId);
  if (hand) showHand(hand);
});
elements.handsBody.addEventListener("keydown", event => {
  if (!event.target.matches("tr[data-hand-id]")) return;
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    const hand = findSelectedHand(event.target.dataset.handId);
    if (hand) showHand(hand);
  }
});
document.querySelector("#close-dialog").addEventListener("click", () => elements.dialog.close());
elements.dialog.addEventListener("close", () => elements.dialog.removeEventListener("keydown", handleReplayKeydown));
elements.dialog.addEventListener("click", event => {
  if (event.target === elements.dialog) elements.dialog.close();
});
elements.chartExpand.addEventListener("click", showSessionsChartDialog);
elements.chartDialogClose.addEventListener("click", () => elements.chartDialog.close());
elements.chartDialog.addEventListener("click", event => {
  if (event.target === elements.chartDialog) elements.chartDialog.close();
});
elements.chartInteraction.addEventListener("pointermove", handleSessionsChartPointer);
elements.chartInteraction.addEventListener("pointerdown", handleSessionsChartPointer);
elements.chartInteraction.addEventListener("pointerleave", hideSessionsChartTooltip);
elements.chartInteraction.addEventListener("keydown", handleSessionsChartKeydown);
elements.handAnnotationClose.addEventListener("click", () => elements.handAnnotationDialog.close());
elements.handAnnotationDialog.addEventListener("close", () => {
  state.selectedAnnotationHand = null;
});
elements.handAnnotationDialog.addEventListener("click", event => {
  if (event.target === elements.handAnnotationDialog) elements.handAnnotationDialog.close();
});
elements.handAnnotationForm.addEventListener("submit", event => {
  event.preventDefault();
  const hand = state.selectedAnnotationHand;
  if (!hand) return;
  const markers = [...elements.handAnnotationForm.querySelectorAll('input[name="hand-marker"]:checked')]
    .map(input => input.value);
  void saveHandAnnotation(hand, markers, elements.handAnnotationText.value, true);
});
document.querySelector("#close-ai-analysis").addEventListener("click", () => elements.aiDialog.close());
elements.aiDialog.addEventListener("click", event => {
  if (event.target === elements.aiDialog) elements.aiDialog.close();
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
