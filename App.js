// App.js — Agente de Pedidos por WhatsApp · ANDALIÉN (A10 Distribución Nacional)
// Solo usa react-native + react; funciona en Expo Go sin instalar paquetes extra.
import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, TextInput, FlatList, TouchableOpacity, KeyboardAvoidingView,
  Platform, StatusBar, Modal, ScrollView, StyleSheet,
} from 'react-native';
import { GREETING, CATALOG, initialBotState, processMessage } from './bot';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hhmm = () => new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
const EXAMPLES = [
  'Hola, soy de Ferretería El Constructor, necesito 50 MDF y 20 terciado',
  'Barraca Sur: 100 pino 2x4 y 30 molduras guardapolvo',
  'Para Constructora Andalién, quinientos pino aserrado',
  'Cliente Maderas Pérez, 40 tableros MDF',
];

// Renderiza *negrita* al estilo WhatsApp
function Rich({ text, style }) {
  const parts = text.split(/(\*[^*]+\*)/g);
  return (
    <Text style={style}>
      {parts.map((p, i) =>
        p.length > 2 && p.startsWith('*') && p.endsWith('*') ? (
          <Text key={i} style={{ fontWeight: 'bold' }}>{p.slice(1, -1)}</Text>
        ) : (
          p
        )
      )}
    </Text>
  );
}

export default function App() {
  const idRef = useRef(1);
  const mk = (from, text) => ({ id: String(idRef.current++), from, text, time: hhmm() });

  const [bot, setBot] = useState(initialBotState());
  const [messages, setMessages] = useState(() => [mk('bot', GREETING)]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [panel, setPanel] = useState(false);
  const [tab, setTab] = useState('stock');
  const listRef = useRef(null);

  useEffect(() => {
    const t = setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(t);
  }, [messages, typing]);

  async function send(textArg) {
    const text = (textArg ?? input).trim();
    if (!text || typing) return;
    setInput('');
    setMessages((m) => [...m, mk('user', text)]);
    setTyping(true);
    const res = processMessage(text, bot);
    setBot(res.state);
    for (const reply of res.replies) {
      await sleep(900);
      setMessages((m) => [...m, mk('bot', reply)]);
    }
    setTyping(false);
  }

  function reset() {
    idRef.current = 1;
    setBot(initialBotState());
    setMessages([mk('bot', GREETING)]);
    setPanel(false);
  }

  const showConfirmChips = bot.stage === 'confirm' && !typing;
  const showExamples = bot.stage === 'idle' && !typing && messages.length <= 3;

  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <StatusBar barStyle="light-content" backgroundColor="#075E54" />

      {/* Cabecera */}
      <View style={s.header}>
        <View style={s.avatar}><Text style={s.avatarTxt}>A</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>ANDALIÉN · Pedidos</Text>
          <Text style={s.subtitle}>{typing ? 'escribiendo…' : 'Agente A10 · Distribución Nacional'}</Text>
        </View>
        <TouchableOpacity onPress={() => setPanel(true)} style={s.menuBtn}>
          <Text style={s.menuTxt}>📊</Text>
        </TouchableOpacity>
      </View>

      {/* Chat */}
      <FlatList
        ref={listRef}
        style={s.chat}
        contentContainerStyle={{ padding: 10, paddingBottom: 16 }}
        data={messages}
        keyExtractor={(m) => m.id}
        renderItem={({ item }) => {
          const mine = item.from === 'user';
          return (
            <View style={[s.bubble, mine ? s.bubbleMe : s.bubbleBot]}>
              <Rich text={item.text} style={s.msgTxt} />
              <Text style={s.time}>{item.time}{mine ? '  ✓✓' : ''}</Text>
            </View>
          );
        }}
        ListFooterComponent={
          typing ? (
            <View style={[s.bubble, s.bubbleBot]}><Text style={s.msgTxt}>● ● ●</Text></View>
          ) : null
        }
      />

      {/* Respuestas rápidas */}
      {showConfirmChips && (
        <View style={s.chipsRow}>
          <TouchableOpacity style={s.chip} onPress={() => send('Sí')}><Text style={s.chipTxt}>✅ Sí</Text></TouchableOpacity>
          <TouchableOpacity style={s.chip} onPress={() => send('No')}><Text style={s.chipTxt}>❌ No</Text></TouchableOpacity>
        </View>
      )}
      {showExamples && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.examples} contentContainerStyle={{ paddingHorizontal: 8 }}>
          {EXAMPLES.map((e) => (
            <TouchableOpacity key={e} style={s.chip} onPress={() => setInput(e)}>
              <Text style={s.chipTxt} numberOfLines={1}>{e}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {/* Entrada */}
      <View style={s.inputRow}>
        <TextInput
          style={s.input}
          value={input}
          onChangeText={setInput}
          placeholder="Escribe tu pedido…"
          multiline
          onSubmitEditing={() => send()}
        />
        <TouchableOpacity style={[s.sendBtn, (!input.trim() || typing) && { opacity: 0.5 }]} onPress={() => send()} disabled={!input.trim() || typing}>
          <Text style={s.sendTxt}>➤</Text>
        </TouchableOpacity>
      </View>

      {/* Panel SAP / Data Lake / Teams (simulado) */}
      <Modal visible={panel} animationType="slide" onRequestClose={() => setPanel(false)}>
        <View style={s.panel}>
          <View style={s.panelHeader}>
            <Text style={s.title}>Sistemas (simulados)</Text>
            <TouchableOpacity onPress={() => setPanel(false)}><Text style={s.closeTxt}>Cerrar ✕</Text></TouchableOpacity>
          </View>
          <View style={s.tabs}>
            {[['stock', 'Stock SAP'], ['orders', 'Pedidos SD'], ['bo', 'Backoffice']].map(([k, label]) => (
              <TouchableOpacity key={k} style={[s.tab, tab === k && s.tabOn]} onPress={() => setTab(k)}>
                <Text style={[s.tabTxt, tab === k && { color: '#075E54', fontWeight: 'bold' }]}>
                  {label}{k === 'orders' ? ` (${bot.orders.length})` : k === 'bo' ? ` (${bot.backoffice.length})` : ''}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <ScrollView contentContainerStyle={{ padding: 14 }}>
            {tab === 'stock' &&
              Object.entries(CATALOG).map(([id, p]) => (
                <View key={id} style={s.card}>
                  <Text style={s.cardTitle}>ID {id} · {p.name}</Text>
                  <Text style={bot.stock[id] === 0 ? s.stockZero : s.stockOk}>Stock: {bot.stock[id]} unidades{bot.stock[id] === 0 ? ' — Quiebre de stock' : ''}</Text>
                </View>
              ))}
            {tab === 'orders' && (bot.orders.length === 0 ? <Text style={s.empty}>Aún no hay pedidos creados en SAP SD.</Text> :
              bot.orders.map((o) => (
                <View key={o.number} style={s.card}>
                  <Text style={s.cardTitle}>Pedido {o.number}</Text>
                  <Text>{o.client} · {o.at}</Text>
                  {o.items.map((it) => <Text key={it.id}>• {it.qty} × {it.name}</Text>)}
                  <Text style={s.stockOk}>{o.status} · Registrado en Data Lake</Text>
                </View>
              )))}
            {tab === 'bo' && (bot.backoffice.length === 0 ? <Text style={s.empty}>Sin excepciones. Backoffice (Teams) no tiene casos pendientes.</Text> :
              bot.backoffice.map((b) => (
                <View key={b.id} style={s.card}>
                  <Text style={s.cardTitle}>{b.id} · En espera</Text>
                  <Text>{b.client} · {b.at}</Text>
                  {b.items.map((it, i) => <Text key={i}>• {it.qty ?? '¿?'} × {it.name}</Text>)}
                  <Text style={s.stockZero}>Motivo: {b.reason}</Text>
                  <Text style={s.small}>Mensaje original: “{b.raw}”</Text>
                </View>
              )))}
          </ScrollView>
          <TouchableOpacity style={s.resetBtn} onPress={reset}><Text style={s.resetTxt}>Reiniciar demo (stock y conversación)</Text></TouchableOpacity>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const TOP = Platform.OS === 'ios' ? 50 : (StatusBar.currentHeight || 24) + 6;
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#ECE5DD' },
  header: { backgroundColor: '#075E54', paddingTop: TOP, paddingBottom: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#25D366', alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  avatarTxt: { color: '#fff', fontWeight: 'bold', fontSize: 18 },
  title: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  subtitle: { color: '#d9f2ec', fontSize: 12 },
  menuBtn: { padding: 8 },
  menuTxt: { fontSize: 22 },
  chat: { flex: 1 },
  bubble: { maxWidth: '85%', borderRadius: 10, paddingHorizontal: 10, paddingTop: 7, paddingBottom: 4, marginVertical: 3 },
  bubbleMe: { alignSelf: 'flex-end', backgroundColor: '#DCF8C6' },
  bubbleBot: { alignSelf: 'flex-start', backgroundColor: '#fff' },
  msgTxt: { fontSize: 15, color: '#111' },
  time: { fontSize: 10, color: '#777', alignSelf: 'flex-end', marginTop: 2 },
  chipsRow: { flexDirection: 'row', justifyContent: 'center', paddingVertical: 6 },
  examples: { maxHeight: 46, flexGrow: 0 },
  chip: { backgroundColor: '#fff', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8, marginHorizontal: 4, marginVertical: 4, maxWidth: 280, borderWidth: 1, borderColor: '#cfd8dc' },
  chipTxt: { color: '#075E54', fontSize: 13 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', padding: 8, paddingBottom: Platform.OS === 'ios' ? 26 : 12, backgroundColor: '#F0F0F0' },
  input: { flex: 1, backgroundColor: '#fff', borderRadius: 22, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, maxHeight: 110, fontSize: 15 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#075E54', alignItems: 'center', justifyContent: 'center', marginLeft: 6 },
  sendTxt: { color: '#fff', fontSize: 18 },
  panel: { flex: 1, backgroundColor: '#F7F7F7' },
  panelHeader: { backgroundColor: '#075E54', paddingTop: TOP, paddingBottom: 12, paddingHorizontal: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  closeTxt: { color: '#fff', fontSize: 14 },
  tabs: { flexDirection: 'row', backgroundColor: '#fff' },
  tab: { flex: 1, padding: 12, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: '#075E54' },
  tabTxt: { color: '#555', fontSize: 13 },
  card: { backgroundColor: '#fff', borderRadius: 10, padding: 12, marginBottom: 10, elevation: 1 },
  cardTitle: { fontWeight: 'bold', marginBottom: 4 },
  stockOk: { color: '#2e7d32' },
  stockZero: { color: '#c62828' },
  small: { color: '#777', fontSize: 12, marginTop: 4 },
  empty: { color: '#777', textAlign: 'center', marginTop: 30 },
  resetBtn: { margin: 12, padding: 14, borderRadius: 10, backgroundColor: '#075E54', alignItems: 'center' },
  resetTxt: { color: '#fff', fontWeight: 'bold' },
});
