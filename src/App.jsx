import React, { useState, useEffect } from 'react';
// Firebaseの機能を読み込み
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { 
  getFirestore, collection, addDoc, onSnapshot, 
  query, orderBy, serverTimestamp, writeBatch, getDocs, deleteDoc
} from 'firebase/firestore';
// アイコンの読み込み
import { 
  Activity, CheckCircle, FileText, Ambulance, LogOut, 
  BarChart3, Download, Trash2, AlertTriangle, Settings, MapPin
} from 'lucide-react';

// ==========================================
// 【重要】ここにFirebaseの設定を貼り付けます
// ==========================================
const firebaseConfig = {
  apiKey: "AIzaSyC6zNXd_D-i0yh0Rri8v4zzr-AHlOxL6iY",
  authDomain: "triage-app-24491.firebaseapp.com",
  projectId: "triage-app-24491",
  storageBucket: "triage-app-24491.firebasestorage.app",
  messagingSenderId: "151881069204",
  appId: "1:151881069204:web:a46d5de0be34eb59623a81"
};

// --- Firebaseの初期化 ---
let app, auth, db;
let isConfigured = false;

if (firebaseConfig.apiKey !== "YOUR_API_KEY") {
  try {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    isConfigured = true;
  } catch (e) {
    console.error("Firebase Init Error:", e);
  }
}

// --- 定数定義 ---
const TRIAGE_COLORS = {
  BLACK: { id: 'black', label: '黒 (死亡)', color: 'bg-gray-900', text: 'text-white', border: 'border-gray-900' },
  RED: { id: 'red', label: '赤 (最優先)', color: 'bg-red-600', text: 'text-white', border: 'border-red-600' },
  YELLOW: { id: 'yellow', label: '黄 (待機)', color: 'bg-yellow-400', text: 'text-black', border: 'border-yellow-400' },
  GREEN: { id: 'green', label: '緑 (軽処置)', color: 'bg-green-500', text: 'text-white', border: 'border-green-500' },
};
const TEAMS = Array.from({ length: 15 }, (_, i) => `救急隊・小隊 ${i + 1}`);

// --- アプリ本体 ---
export default function App() {
  const [user, setUser] = useState(null);
  const [mode, setMode] = useState('login'); // login | input | admin
  const [myTeam, setMyTeam] = useState(TEAMS[0]);
  const [myEvent, setMyEvent] = useState('第1事案');
  
  const [records, setRecords] = useState([]);
  const [adminFilterEvent, setAdminFilterEvent] = useState('ALL');

  const [tagNumber, setTagNumber] = useState('');
  const [selectedColor, setSelectedColor] = useState(null);
  const [ageGroup, setAgeGroup] = useState('adult');
  const [gender, setGender] = useState('unknown');
  const [notes, setNotes] = useState('');
  const [lastEntry, setLastEntry] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isConfigured) return;

    signInAnonymously(auth).catch((error) => {
      console.error("Auth Error:", error);
      alert("認証エラー: Firebaseの設定を確認してください");
    });

    const unsubscribeAuth = onAuthStateChanged(auth, (u) => setUser(u));

    const q = query(collection(db, 'triage_records'), orderBy('timestamp', 'desc'));
    const unsubscribeData = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        timestamp: doc.data().timestamp ? doc.data().timestamp.toDate() : new Date(),
        eventName: doc.data().eventName || '不明な事案'
      }));
      setRecords(data);
    }, (error) => {
      console.error("Data Error:", error);
    });

    return () => {
      unsubscribeAuth();
      unsubscribeData();
    };
  }, []);

  const handleSubmit = async () => {
    if (!tagNumber || !selectedColor) {
      alert('タッグ番号と色は必須です');
      return;
    }
    setIsSubmitting(true);
    try {
      await addDoc(collection(db, 'triage_records'), {
        teamId: myTeam,
        eventName: myEvent,
        tagNumber,
        triageColor: selectedColor,
        ageGroup,
        gender,
        notes,
        timestamp: serverTimestamp()
      });

      setLastEntry({ number: tagNumber, color: selectedColor });
      setTagNumber('');
      setSelectedColor(null);
      setNotes('');
      setGender('unknown');
      setAgeGroup('adult');
    } catch (e) {
      console.error(e);
      alert("送信エラー: Firestoreの設定を確認してください");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClear = async () => {
    if (!confirm('【警告】全データを削除しますか？')) return;
    try {
      const q = query(collection(db, 'triage_records'));
      const snapshot = await getDocs(q);
      const batch = writeBatch(db);
      snapshot.docs.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
      alert('全データを削除しました');
    } catch (e) {
      alert('削除失敗: ' + e.message);
    }
  };

  const handleDownload = () => {
    const targetRecords = adminFilterEvent === 'ALL' 
      ? records 
      : records.filter(r => r.eventName === adminFilterEvent);
    
    if (targetRecords.length === 0) return;
    
    const headers = ['日時,事案名,隊ID,タッグNo,判定,年代,性別,備考'];
    const rows = targetRecords.map(r => {
      const time = r.timestamp.toLocaleString();
      return `${time},${r.eventName},${r.teamId},${r.tagNumber},${r.triageColor},${r.ageGroup},${r.gender},${r.notes}`;
    });
    const csvContent = headers.concat(rows).join('\n');
    const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `triage_${adminFilterEvent}.csv`;
    link.click();
  };

  if (!isConfigured) {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center p-6">
        <div className="max-w-xl w-full bg-slate-800 p-8 rounded-xl border border-slate-700 text-center">
          <Settings className="w-16 h-16 text-blue-400 mx-auto mb-4" />
          <h1 className="text-3xl font-bold mb-4">セットアップが必要です</h1>
          <p className="text-slate-300 mb-6">
            この画面（プレビュー）にはまだ Firebase のキーが設定されていません。<br/>
            <br/>
            お手元の <strong>VS Code</strong> の <code>src/App.jsx</code> に<br/>
            コードを貼り付けて、キーを書き換えてください。
          </p>
        </div>
      </div>
    );
  }

  if (mode === 'login') {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-xl shadow-lg max-w-md w-full text-center">
          <div className="flex justify-center mb-4"><div className="p-3 bg-red-100 rounded-full text-red-600"><Activity size={32} /></div></div>
          <h1 className="text-2xl font-bold text-slate-800 mb-6">オンライン・トリアージ</h1>
          <div className="space-y-4 text-left">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1 flex items-center gap-2"><MapPin size={16}/> 事案名</label>
              <input type="text" value={myEvent} onChange={(e) => setMyEvent(e.target.value)} placeholder="例: 〇〇交差点事故" className="w-full p-3 border rounded-lg bg-slate-50 font-bold text-lg outline-none"/>
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1">所属</label>
              <div className="grid grid-cols-2 gap-2 mb-2">
                <button onClick={() => setMyTeam('HQ')} className={`p-3 border rounded text-center ${myTeam==='HQ' ? 'bg-indigo-50 border-indigo-500 text-indigo-700 font-bold' : 'hover:bg-slate-50'}`}><BarChart3 className="mx-auto mb-1"/>本部指令</button>
                <button onClick={() => setMyTeam(TEAMS[0])} className={`p-3 border rounded text-center ${myTeam!=='HQ' ? 'bg-blue-50 border-blue-500 text-blue-700 font-bold' : 'hover:bg-slate-50'}`}><Ambulance className="mx-auto mb-1"/>現場隊員</button>
              </div>
              {myTeam !== 'HQ' && <select value={myTeam} onChange={(e) => setMyTeam(e.target.value)} className="w-full p-3 border rounded-lg bg-slate-50">{TEAMS.map(t => <option key={t} value={t}>{t}</option>)}</select>}
            </div>
          </div>
          <button onClick={() => { if(!myEvent) return alert("事案名を入力してください"); setMode(myTeam === 'HQ' ? 'admin' : 'input'); }} className="w-full bg-slate-900 text-white py-4 rounded-lg font-bold mt-6 hover:bg-slate-800 transition shadow-lg">活動開始</button>
        </div>
      </div>
    );
  }

  if (mode === 'input') {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <div className="bg-slate-900 text-white p-4 sticky top-0 z-10 shadow">
          <div className="flex justify-between items-center">
            <div><div className="flex items-center gap-2 text-blue-300 text-xs font-bold mb-0.5"><MapPin size={12}/> {myEvent}</div><h2 className="font-bold text-lg">{myTeam}</h2></div>
            <button onClick={() => setMode('login')} className="bg-slate-800 p-2 rounded text-xs"><LogOut size={16}/></button>
          </div>
        </div>
        <div className="flex-1 p-4 max-w-xl mx-auto w-full space-y-5">
           {lastEntry && <div className="bg-white p-3 rounded-lg border border-green-200 flex items-center justify-between shadow-sm animate-bounce"><span className="text-green-700 text-sm font-bold flex items-center gap-2"><CheckCircle size={16} /> 送信完了: No.{lastEntry.number}</span><span className={`px-2 py-1 rounded text-xs font-bold text-white ${TRIAGE_COLORS[lastEntry.color.toUpperCase()].color}`}>{TRIAGE_COLORS[lastEntry.color.toUpperCase()].label}</span></div>}
          <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
            <label className="block text-sm font-bold text-slate-700 mb-1">タッグ番号</label>
            <div className="flex gap-2"><div className="bg-slate-100 px-3 flex items-center rounded-l border border-r-0 border-slate-300 text-slate-500 font-mono">No.</div><input type="number" value={tagNumber} onChange={(e) => setTagNumber(e.target.value)} className="flex-1 p-3 border border-slate-300 rounded-r text-2xl font-mono font-bold outline-none focus:ring-2 focus:ring-blue-500" placeholder="001"/></div>
          </div>
          <div className="grid grid-cols-2 gap-3 h-40">
            {Object.values(TRIAGE_COLORS).map((c) => (
              <button key={c.id} onClick={() => setSelectedColor(c.id)} className={`rounded-xl border-2 flex flex-col items-center justify-center transition-all ${selectedColor === c.id ? `${c.color} border-transparent text-white scale-105 shadow-lg ring-2 ring-offset-2 ring-slate-300` : `bg-white ${c.border} text-slate-700 hover:bg-slate-50`}`}><span className="text-lg font-bold">{c.label}</span></button>
            ))}
          </div>
          <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 space-y-3">
             <div className="flex gap-2 text-sm">{['child:小児', 'adult:成人', 'elderly:高齢'].map(opt => { const [val, label] = opt.split(':'); return <button key={val} onClick={() => setAgeGroup(val)} className={`flex-1 py-2 rounded border ${ageGroup === val ? 'bg-slate-700 text-white' : 'bg-white text-slate-600'}`}>{label}</button> })}</div>
             <div className="flex gap-2 text-sm">{['male:男性', 'female:女性', 'unknown:不明'].map(opt => { const [val, label] = opt.split(':'); return <button key={val} onClick={() => setGender(val)} className={`flex-1 py-2 rounded border ${gender === val ? 'bg-slate-700 text-white' : 'bg-white text-slate-600'}`}>{label}</button> })}</div>
             <input className="w-full p-2 border border-slate-300 rounded text-sm" placeholder="特記事項" value={notes} onChange={e => setNotes(e.target.value)}/>
          </div>
          <button onClick={handleSubmit} disabled={isSubmitting} className="w-full bg-blue-600 text-white font-bold py-4 rounded-xl shadow-lg active:scale-95 transition-transform disabled:opacity-50">{isSubmitting ? '送信中...' : 'データを送信'}</button>
        </div>
      </div>
    );
  }

  if (mode === 'admin') {
    const eventList = Array.from(new Set(records.map(r => r.eventName))).sort();
    const filteredRecords = adminFilterEvent === 'ALL' ? records : records.filter(r => r.eventName === adminFilterEvent);
    const stats = filteredRecords.reduce((acc, r) => { acc[r.triageColor] = (acc[r.triageColor] || 0) + 1; return acc; }, {});

    return (
      <div className="min-h-screen bg-slate-100 p-6 flex flex-col">
        <div className="max-w-6xl mx-auto w-full">
          <div className="flex flex-col md:flex-row justify-between items-center mb-6 gap-4">
            <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2"><Activity className="text-red-500"/> 統合管制本部</h1>
            <div className="flex items-center gap-2 bg-white p-2 rounded-lg shadow-sm border border-slate-200">
              <MapPin size={18} className="text-slate-400"/><select value={adminFilterEvent} onChange={(e) => setAdminFilterEvent(e.target.value)} className="bg-transparent font-bold text-slate-700 outline-none"><option value="ALL">全ての事案を表示</option>{eventList.map(e => <option key={e} value={e}>{e}</option>)}</select>
            </div>
            <button onClick={() => setMode('login')} className="bg-slate-200 px-4 py-2 rounded hover:bg-slate-300 text-sm">ログアウト</button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <div className="bg-white p-4 rounded border-l-4 border-red-600 shadow-sm"><div className="text-slate-500 text-xs font-bold">赤 (最優先)</div><div className="text-3xl font-bold text-red-600">{stats.red || 0}</div></div>
            <div className="bg-white p-4 rounded border-l-4 border-yellow-400 shadow-sm"><div className="text-slate-500 text-xs font-bold">黄 (待機)</div><div className="text-3xl font-bold text-yellow-600">{stats.yellow || 0}</div></div>
            <div className="bg-white p-4 rounded border-l-4 border-green-500 shadow-sm"><div className="text-slate-500 text-xs font-bold">緑 (軽処置)</div><div className="text-3xl font-bold text-green-600">{stats.green || 0}</div></div>
            <div className="bg-white p-4 rounded border-l-4 border-gray-800 shadow-sm"><div className="text-slate-500 text-xs font-bold">黒 (死亡)</div><div className="text-3xl font-bold text-gray-800">{stats.black || 0}</div></div>
          </div>
          <div className="bg-white p-4 rounded-xl shadow-sm mb-6 flex gap-4"><button onClick={handleDownload} className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded font-bold hover:bg-green-700"><Download size={18}/> 表示データをCSV出力</button><button onClick={handleClear} className="flex items-center gap-2 bg-red-100 text-red-600 px-4 py-2 rounded font-bold hover:bg-red-200 ml-auto"><Trash2 size={18}/> 全データ消去</button></div>
          <div className="bg-white rounded-xl shadow-sm overflow-hidden overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-slate-50 text-slate-500"><tr><th className="p-3">時間</th><th className="p-3">事案名</th><th className="p-3">隊ID</th><th className="p-3">No</th><th className="p-3">判定</th><th className="p-3">属性</th><th className="p-3">備考</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecords.map(r => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="p-3 font-mono text-slate-500">{r.timestamp.toLocaleTimeString()}</td><td className="p-3 font-bold text-blue-600">{r.eventName}</td><td className="p-3 font-bold text-slate-700">{r.teamId}</td><td className="p-3 font-mono font-bold">{r.tagNumber}</td>
                    <td className="p-3"><span className={`px-2 py-1 rounded text-xs text-white ${TRIAGE_COLORS[r.triageColor.toUpperCase()].color}`}>{TRIAGE_COLORS[r.triageColor.toUpperCase()].label}</span></td>
                    <td className="p-3 text-slate-600">{r.ageGroup} / {r.gender}</td><td className="p-3 text-slate-500 max-w-xs truncate">{r.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }
}