import React, { useState, useEffect } from 'react';
import { 
  LayoutDashboard, 
  Users, 
  Pill, 
  MessageSquare, 
  Settings, 
  LogOut, 
  Plus, 
  Search, 
  ChevronRight, 
  AlertCircle,
  CheckCircle2,
  Clock,
  Building2,
  Phone,
  CreditCard,
  Mail,
  User as UserIcon,
  Menu,
  X,
  Stethoscope,
  BriefcaseMedical
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  db, 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  Timestamp,
  handleFirestoreError,
  OperationType
} from './firebase';
import { cn } from './lib/utils';
import { format, addDays } from 'date-fns';

// --- Types ---

type InstitutionType = "poste de sante" | "health center" | "hospital" | "pharmacy" | "clinic";
type UserRole = "nurse" | "doctor" | "pharmacist";

interface Organization {
  name: string;
  role: UserRole;
  phoneNumber: string;
  idNumber: string;
  institutionName: string;
  institutionEmail: string;
  institutionType: InstitutionType;
}

interface Patient {
  id: string;
  name: string;
  phoneNumber: string;
  idNumber: string;
  placeOfBirth: string;
  placeOfResidence: string;
  organizationId: string;
  // Medication info
  medicines: string[];
  startDate: string;
  endDate: string;
  sessionTimes: string[];
}

interface SMSLog {
  id: string;
  patientId: string;
  phoneNumber: string;
  message: string;
  status: "sent" | "failed";
  timestamp: any;
  error?: string;
}

// --- Components ---

const Button = ({ className, variant = 'primary', size = 'md', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost', size?: 'sm' | 'md' | 'lg' }) => {
  const variants = {
    primary: 'bg-teal-600 text-white hover:bg-teal-700 shadow-sm',
    secondary: 'bg-slate-800 text-white hover:bg-slate-900 shadow-sm',
    outline: 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
    danger: 'bg-red-600 text-white hover:bg-red-700 shadow-sm',
    ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  };

  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-6 py-3 text-base',
  };

  return (
    <button 
      className={cn(
        'inline-flex items-center justify-center rounded-lg font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
};

const Input = ({ className, label, error, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label?: string, error?: string }) => (
  <div className="space-y-1 w-full text-left">
    {label && <label className="text-sm font-medium text-slate-700">{label}</label>}
    <input 
      className={cn(
        'flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
        error && 'border-red-500 focus:ring-red-500',
        className
      )}
      {...props}
    />
    {error && <p className="text-xs text-red-500">{error}</p>}
  </div>
);

const Select = ({ className, label, error, options, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string, error?: string, options: { value: string, label: string }[] }) => (
  <div className="space-y-1 w-full text-left">
    {label && <label className="text-sm font-medium text-slate-700">{label}</label>}
    <select 
      className={cn(
        'flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
        error && 'border-red-500 focus:ring-red-500',
        className
      )}
      {...props}
    >
      <option value="">Select an option</option>
      {options.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
    </select>
    {error && <p className="text-xs text-red-500">{error}</p>}
  </div>
);

const Card = ({ children, className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div 
    className={cn('bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden', className)}
    {...props}
  >
    {children}
  </div>
);

// --- Main App ---

export default function App() {
  const [user, setUser] = useState<Organization | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState<'dashboard' | 'patients' | 'logs' | 'settings'>('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  // Data states
  const [patients, setPatients] = useState<Patient[]>([]);
  const [logs, setLogs] = useState<SMSLog[]>([]);

  useEffect(() => {
    const savedUser = localStorage.getItem('medremind_session');
    if (savedUser) {
      const parsedUser = JSON.parse(savedUser) as Organization;
      setUser(parsedUser);
      setupListeners(parsedUser.institutionEmail);
    }
    setLoading(false);
  }, []);

  const setupListeners = (orgEmail: string) => {
    const patientsUnsub = onSnapshot(
      query(collection(db, 'patients'), where('organizationId', '==', orgEmail)),
      (snapshot) => {
        setPatients(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Patient)));
      }
    );

    const logsUnsub = onSnapshot(
      collection(db, 'smsLogs'),
      (snapshot) => {
        setLogs(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as SMSLog)).sort((a, b) => b.timestamp?.seconds - a.timestamp?.seconds));
      }
    );

    return () => {
      patientsUnsub();
      logsUnsub();
    };
  };

  const handleLogin = (org: Organization) => {
    setUser(org);
    localStorage.setItem('medremind_session', JSON.stringify(org));
    setupListeners(org.institutionEmail);
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem('medremind_session');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-600"></div>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen onLogin={handleLogin} />;
  }

  return (
    <div className="min-h-screen flex bg-slate-50 overflow-hidden">
      {/* Sidebar */}
      <motion.aside 
        initial={false}
        animate={{ 
          width: isSidebarOpen ? (window.innerWidth < 1024 ? '100%' : 280) : 0,
          x: isSidebarOpen ? 0 : -280
        }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className={cn(
          "bg-slate-900 text-slate-300 flex-shrink-0 z-50",
          window.innerWidth < 1024 && "fixed inset-y-0 left-0"
        )}
      >
        <div className="w-[280px] flex flex-col h-full">
          <div className="p-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-teal-500 rounded-xl flex items-center justify-center text-white shadow-lg shadow-teal-500/20">
                <Pill size={24} />
              </div>
              <span className="text-xl font-bold text-white tracking-tight">MedRemind</span>
            </div>
            <button 
              onClick={() => setIsSidebarOpen(false)}
              className="lg:hidden p-2 text-slate-400 hover:text-white"
            >
              <X size={20} />
            </button>
          </div>

          <nav className="flex-1 px-4 space-y-1 mt-4">
            <SidebarItem 
              icon={<LayoutDashboard size={20} />} 
              label="Dashboard" 
              active={activeView === 'dashboard'} 
              onClick={() => { setActiveView('dashboard'); if(window.innerWidth < 1024) setIsSidebarOpen(false); }} 
            />
            <SidebarItem 
              icon={<Users size={20} />} 
              label="Patients" 
              active={activeView === 'patients'} 
              onClick={() => { setActiveView('patients'); if(window.innerWidth < 1024) setIsSidebarOpen(false); }} 
            />
            <SidebarItem 
              icon={<MessageSquare size={20} />} 
              label="SMS Logs" 
              active={activeView === 'logs'} 
              onClick={() => { setActiveView('logs'); if(window.innerWidth < 1024) setIsSidebarOpen(false); }} 
            />
            <SidebarItem 
              icon={<Settings size={20} />} 
              label="Settings" 
              active={activeView === 'settings'} 
              onClick={() => { setActiveView('settings'); if(window.innerWidth < 1024) setIsSidebarOpen(false); }} 
            />
          </nav>

          <div className="p-4 border-t border-slate-800">
            <div className="flex items-center gap-3 px-2 py-3">
              <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-xs font-medium text-white">
                {user.name?.charAt(0) || 'U'}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-white truncate">{user.name}</p>
                <p className="text-xs text-slate-500 truncate capitalize">{user.role} • {user.institutionName}</p>
              </div>
            </div>
            <button 
              onClick={handleLogout}
              className="flex items-center gap-3 w-full px-2 py-2 text-sm font-medium text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
            >
              <LogOut size={18} />
              Sign Out
            </button>
          </div>
        </div>
      </motion.aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        <header className="h-16 bg-white border-b border-slate-200 flex items-center gap-4 px-6 lg:px-8">
          <button 
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <Menu size={20} />
          </button>
          
          <div className="flex-1 flex justify-end items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 text-sm text-slate-500 bg-slate-100 px-3 py-1.5 rounded-full">
              <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
              {user.institutionType}
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-6 lg:p-8">
          <AnimatePresence mode="wait">
            {activeView === 'dashboard' && (
              <motion.div 
                key="dashboard"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-8"
              >
                <div className="flex flex-col gap-1">
                  <h1 className="text-2xl font-bold text-slate-900">Welcome back, {user.name}</h1>
                  <p className="text-slate-500">Here's what's happening with your patients today.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  <StatCard icon={<Users className="text-blue-600" />} label="Total Patients" value={patients.length.toString()} color="blue" />
                  <StatCard icon={<Pill className="text-teal-600" />} label="Active Reminders" value={patients.length.toString()} color="teal" />
                  <StatCard icon={<MessageSquare className="text-purple-600" />} label="SMS Sent Today" value={logs.filter(l => format(l.timestamp?.toDate() || new Date(), 'yyyy-MM-dd') === format(new Date(), 'yyyy-MM-dd')).length.toString()} color="purple" />
                  <StatCard icon={<AlertCircle className="text-red-600" />} label="Failed Alerts" value={logs.filter(l => l.status === 'failed').length.toString()} color="red" />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  <Card className="p-6">
                    <div className="flex items-center justify-between mb-6">
                      <h2 className="text-lg font-semibold">Recent SMS Logs</h2>
                      <Button variant="ghost" size="sm" onClick={() => setActiveView('logs')}>View All</Button>
                    </div>
                    <div className="space-y-4">
                      {logs.slice(0, 5).map(log => (
                        <div key={log.id} className="flex items-center gap-4 p-3 rounded-lg hover:bg-slate-50 transition-colors border border-transparent hover:border-slate-100">
                          <div className={cn(
                            "w-10 h-10 rounded-full flex items-center justify-center",
                            log.status === 'sent' ? "bg-green-100 text-green-600" : "bg-red-100 text-red-600"
                          )}>
                            {log.status === 'sent' ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">{log.message}</p>
                            <p className="text-xs text-slate-500">{format(log.timestamp?.toDate() || new Date(), 'MMM d, h:mm a')}</p>
                          </div>
                          <div className="text-xs font-medium text-slate-400">{log.phoneNumber}</div>
                        </div>
                      ))}
                      {logs.length === 0 && <p className="text-center py-8 text-slate-500">No logs yet.</p>}
                    </div>
                  </Card>

                  <Card className="p-6">
                    <div className="flex items-center justify-between mb-6">
                      <h2 className="text-lg font-semibold">Quick Actions</h2>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <QuickAction 
                        icon={<Plus size={24} />} 
                        label="New Patient" 
                        description="Register & Schedule" 
                        onClick={() => setActiveView('patients')} 
                        color="teal"
                      />
                      <QuickAction 
                        icon={<Building2 size={24} />} 
                        label="Institution" 
                        description="Update Profile" 
                        onClick={() => setActiveView('settings')} 
                        color="blue"
                      />
                    </div>
                  </Card>
                </div>
              </motion.div>
            )}

            {activeView === 'patients' && <PatientsView patients={patients} orgId={user.institutionEmail} />}
            {activeView === 'logs' && <LogsView logs={logs} patients={patients} />}
            {activeView === 'settings' && <SettingsView profile={user} onUpdate={handleLogin} userId={user.institutionEmail} />}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}

function PatientsView({ patients, orgId }: { patients: Patient[], orgId: string }) {
  const [isAdding, setIsAdding] = useState(false);
  const [formData, setFormData] = useState<Partial<Patient>>({
    medicines: [''],
    sessionTimes: [''],
    startDate: format(new Date(), 'yyyy-MM-dd'),
    endDate: format(addDays(new Date(), 7), 'yyyy-MM-dd')
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [searchTerm, setSearchTerm] = useState('');

  const filteredPatients = patients.filter(p => 
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    p.phoneNumber.includes(searchTerm) ||
    p.idNumber.includes(searchTerm)
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};
    if (!formData.name) newErrors.name = 'Required';
    if (!formData.phoneNumber || !/^\d{10}$/.test(formData.phoneNumber)) newErrors.phoneNumber = 'Must be 10 digits';
    if (!formData.idNumber || !/^\d{16}$/.test(formData.idNumber)) newErrors.idNumber = 'Must be 16 digits';
    if (!formData.placeOfBirth) newErrors.placeOfBirth = 'Required';
    if (!formData.placeOfResidence) newErrors.placeOfResidence = 'Required';
    if (!formData.startDate) newErrors.startDate = 'Required';
    if (!formData.endDate) newErrors.endDate = 'Required';
    
    const validMeds = formData.medicines?.filter(m => m.trim());
    if (!validMeds?.length) newErrors.medicines = 'Add at least one medicine';
    
    const validTimes = formData.sessionTimes?.filter(t => t.trim());
    if (!validTimes?.length) newErrors.sessionTimes = 'Add at least one session time';
    
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    try {
      const patientData = {
        ...formData,
        organizationId: orgId,
        medicines: validMeds,
        sessionTimes: validTimes
      };
      
      await addDoc(collection(db, 'patients'), patientData);
      
      // Log SMS
      await addDoc(collection(db, 'smsLogs'), {
        patientId: 'new',
        phoneNumber: formData.phoneNumber,
        message: `Hello ${formData.name}, your medication schedule at MedRemind is set from ${formData.startDate} to ${formData.endDate}. Times: ${validTimes?.join(', ')}.`,
        status: 'sent',
        timestamp: Timestamp.now()
      });

      setIsAdding(false);
      setFormData({ medicines: [''], sessionTimes: [''], startDate: format(new Date(), 'yyyy-MM-dd'), endDate: format(addDays(new Date(), 7), 'yyyy-MM-dd') });
      setErrors({});
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'patients');
    }
  };

  const updateArrayField = (field: 'medicines' | 'sessionTimes', index: number, value: string) => {
    const arr = [...(formData[field] || [])];
    arr[index] = value;
    setFormData({ ...formData, [field]: arr });
  };

  const addArrayField = (field: 'medicines' | 'sessionTimes') => {
    setFormData({ ...formData, [field]: [...(formData[field] || []), ''] });
  };

  const removeArrayField = (field: 'medicines' | 'sessionTimes', index: number) => {
    const arr = [...(formData[field] || [])];
    if (arr.length > 1) {
      arr.splice(index, 1);
      setFormData({ ...formData, [field]: arr });
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Patient Management</h1>
          <p className="text-slate-500">Register patients and schedule their medication reminders.</p>
        </div>
        <Button onClick={() => setIsAdding(true)} className="gap-2">
          <Plus size={18} />
          Register Patient
        </Button>
      </div>

      <Card>
        <div className="p-4 border-b border-slate-100 flex items-center gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input 
              type="text" 
              placeholder="Search by name, phone, or ID..." 
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border-none rounded-lg text-sm focus:ring-2 focus:ring-teal-500"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100">
                <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Patient</th>
                <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Contact & ID</th>
                <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Location</th>
                <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Schedule</th>
                <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPatients.map(patient => (
                <tr key={patient.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center text-xs font-bold">
                        {patient.name.charAt(0)}
                      </div>
                      <span className="font-medium text-slate-900">{patient.name}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-sm text-slate-600">{patient.phoneNumber}</div>
                    <div className="text-xs text-slate-400 font-mono">{patient.idNumber}</div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-xs text-slate-500">Birth: {patient.placeOfBirth}</div>
                    <div className="text-xs text-slate-500">Res: {patient.placeOfResidence}</div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-xs font-medium text-slate-700">
                      {format(new Date(patient.startDate), 'MMM d')} - {format(new Date(patient.endDate), 'MMM d')}
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {patient.sessionTimes?.map((t, i) => (
                        <span key={i} className="px-1.5 py-0.5 bg-blue-50 text-blue-600 text-[10px] rounded border border-blue-100 font-bold">{t}</span>
                      ))}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700 hover:bg-red-50" onClick={() => deleteDoc(doc(db, 'patients', patient.id))}>Delete</Button>
                  </td>
                </tr>
              ))}
              {filteredPatients.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-slate-500">
                    No patients found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Add Modal */}
      <AnimatePresence>
        {isAdding && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
              onClick={() => setIsAdding(false)}
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative bg-white rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden max-h-[90vh] flex flex-col"
            >
              <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-xl font-bold">Register New Patient</h2>
                <button onClick={() => setIsAdding(false)} className="p-2 text-slate-400 hover:bg-slate-100 rounded-lg"><X size={20} /></button>
              </div>
              <form onSubmit={handleAdd} className="p-6 space-y-6 overflow-y-auto">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <Input label="Full Name" value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} error={errors.name} />
                  <Input label="Phone Number (10 digits)" placeholder="07..." value={formData.phoneNumber} onChange={e => setFormData({ ...formData, phoneNumber: e.target.value })} error={errors.phoneNumber} />
                  <Input label="ID Number (16 digits)" value={formData.idNumber} onChange={e => setFormData({ ...formData, idNumber: e.target.value })} error={errors.idNumber} />
                  <Input label="Place of Birth" value={formData.placeOfBirth} onChange={e => setFormData({ ...formData, placeOfBirth: e.target.value })} error={errors.placeOfBirth} />
                  <Input label="Place of Residence" value={formData.placeOfResidence} onChange={e => setFormData({ ...formData, placeOfResidence: e.target.value })} error={errors.placeOfResidence} />
                  <div className="grid grid-cols-2 gap-4">
                    <Input label="Start Date" type="date" value={formData.startDate} onChange={e => setFormData({ ...formData, startDate: e.target.value })} error={errors.startDate} />
                    <Input label="End Date" type="date" value={formData.endDate} onChange={e => setFormData({ ...formData, endDate: e.target.value })} error={errors.endDate} />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-sm font-bold text-slate-700 uppercase tracking-wider">Medicines</label>
                      <Button type="button" variant="ghost" size="sm" onClick={() => addArrayField('medicines')} className="text-teal-600"><Plus size={16} className="mr-1" /> Add</Button>
                    </div>
                    <div className="space-y-2">
                      {formData.medicines?.map((med, i) => (
                        <div key={i} className="flex gap-2">
                          <Input placeholder="Medicine name..." value={med} onChange={e => updateArrayField('medicines', i, e.target.value)} />
                          {formData.medicines!.length > 1 && (
                            <button type="button" onClick={() => removeArrayField('medicines', i)} className="p-2 text-slate-400 hover:text-red-600"><X size={18} /></button>
                          )}
                        </div>
                      ))}
                    </div>
                    {errors.medicines && <p className="text-xs text-red-500">{errors.medicines}</p>}
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-sm font-bold text-slate-700 uppercase tracking-wider">Session Times</label>
                      <Button type="button" variant="ghost" size="sm" onClick={() => addArrayField('sessionTimes')} className="text-blue-600"><Plus size={16} className="mr-1" /> Add</Button>
                    </div>
                    <div className="space-y-2">
                      {formData.sessionTimes?.map((time, i) => (
                        <div key={i} className="flex gap-2">
                          <Input type="time" value={time} onChange={e => updateArrayField('sessionTimes', i, e.target.value)} />
                          {formData.sessionTimes!.length > 1 && (
                            <button type="button" onClick={() => removeArrayField('sessionTimes', i)} className="p-2 text-slate-400 hover:text-red-600"><X size={18} /></button>
                          )}
                        </div>
                      ))}
                    </div>
                    {errors.sessionTimes && <p className="text-xs text-red-500">{errors.sessionTimes}</p>}
                  </div>
                </div>

                <div className="flex gap-3 pt-4 sticky bottom-0 bg-white pb-2">
                  <Button type="button" variant="outline" className="flex-1" onClick={() => setIsAdding(false)}>Cancel</Button>
                  <Button type="submit" className="flex-1">Register & Schedule</Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function LogsView({ logs, patients }: { logs: SMSLog[], patients: Patient[] }) {
  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      <div>
        <h1 className="text-2xl font-bold text-slate-900">SMS Logs</h1>
        <p className="text-slate-500">Review the history of all sent and failed SMS notifications.</p>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100">
                <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Recipient</th>
                <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Message</th>
                <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map(log => {
                const patient = patients.find(p => p.id === log.patientId);
                return (
                  <tr key={log.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="font-medium text-slate-900">{patient?.name || 'Unknown'}</span>
                        <span className="text-xs text-slate-500 font-mono">{log.phoneNumber}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-sm text-slate-600 max-w-md line-clamp-2">{log.message}</p>
                    </td>
                    <td className="px-6 py-4">
                      <span className={cn(
                        "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium",
                        log.status === 'sent' ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"
                      )}>
                        {log.status === 'sent' ? 'Sent' : 'Failed'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-500">
                      {format(log.timestamp?.toDate() || new Date(), 'MMM d, h:mm a')}
                    </td>
                  </tr>
                );
              })}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-6 py-12 text-center text-slate-500">
                    No SMS logs found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </motion.div>
  );
}

function SettingsView({ profile, onUpdate, userId }: { profile: Organization, onUpdate: (org: Organization) => void, userId: string }) {
  const [formData, setFormData] = useState<Organization>(profile);
  const [isEditing, setIsEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSave = async () => {
    setSubmitting(true);
    try {
      // Since we're using email as ID in this custom flow
      await setDoc(doc(db, 'organizations', userId), formData as any);
      onUpdate(formData);
      setIsEditing(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'organizations');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="max-w-4xl mx-auto space-y-8"
    >
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Organization Settings</h1>
          <p className="text-slate-500">Manage your institution profile and contact details.</p>
        </div>
        {!isEditing ? (
          <Button onClick={() => setIsEditing(true)}>Edit Profile</Button>
        ) : (
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => { setFormData(profile); setIsEditing(false); }}>Cancel</Button>
            <Button onClick={handleSave} disabled={submitting}>Save Changes</Button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <Card className="lg:col-span-2 p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Full Name</label>
              {isEditing ? <Input value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} /> : <p className="text-slate-900 font-medium">{formData.name}</p>}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Role</label>
              {isEditing ? (
                <Select 
                  value={formData.role} 
                  onChange={e => setFormData({ ...formData, role: e.target.value as UserRole })}
                  options={[
                    { value: 'nurse', label: 'Nurse' },
                    { value: 'doctor', label: 'Doctor' },
                    { value: 'pharmacist', label: 'Pharmacist' },
                  ]}
                />
              ) : <p className="text-slate-900 font-medium capitalize">{formData.role}</p>}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Phone Number</label>
              {isEditing ? <Input value={formData.phoneNumber} onChange={e => setFormData({ ...formData, phoneNumber: e.target.value })} /> : <p className="text-slate-900 font-medium">{formData.phoneNumber}</p>}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">ID Number</label>
              {isEditing ? <Input value={formData.idNumber} onChange={e => setFormData({ ...formData, idNumber: e.target.value })} /> : <p className="text-slate-900 font-medium font-mono">{formData.idNumber}</p>}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Institution Name</label>
              {isEditing ? <Input value={formData.institutionName} onChange={e => setFormData({ ...formData, institutionName: e.target.value })} /> : <p className="text-slate-900 font-medium">{formData.institutionName}</p>}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Institution Email</label>
              <p className="text-slate-900 font-medium">{formData.institutionEmail}</p>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Institution Type</label>
              {isEditing ? (
                <Select 
                  value={formData.institutionType} 
                  onChange={e => setFormData({ ...formData, institutionType: e.target.value as InstitutionType })}
                  options={[
                    { value: 'poste de sante', label: 'Poste de Sante' },
                    { value: 'health center', label: 'Health Center' },
                    { value: 'hospital', label: 'Hospital' },
                    { value: 'pharmacy', label: 'Pharmacy' },
                    { value: 'clinic', label: 'Clinic' },
                  ]}
                />
              ) : <p className="text-slate-900 font-medium capitalize">{formData.institutionType}</p>}
            </div>
          </div>
        </Card>

        <div className="space-y-6">
          <Card className="p-6 bg-teal-600 text-white border-none">
            <div className="flex items-center gap-4 mb-4">
              <div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center">
                <Building2 size={24} />
              </div>
              <div>
                <h3 className="font-bold">Institution Status</h3>
                <p className="text-teal-100 text-xs">Verified Provider</p>
              </div>
            </div>
            <div className="space-y-2 text-sm text-teal-50">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-teal-200" />
                SMS Gateway Active
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-teal-200" />
                Unlimited Patient Records
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-teal-200" />
                24/7 Support Access
              </div>
            </div>
          </Card>
        </div>
      </div>
    </motion.div>
  );
}

// --- Helpers ---

function SidebarItem({ icon, label, active, onClick }: { icon: React.ReactNode, label: string, active: boolean, onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "flex items-center gap-3 w-full px-3 py-2 rounded-lg text-sm font-medium transition-all",
        active 
          ? "bg-teal-600 text-white shadow-lg shadow-teal-600/20" 
          : "text-slate-400 hover:text-white hover:bg-slate-800"
      )}
    >
      {icon}
      {label}
    </button>
  );
}

function StatCard({ icon, label, value, color }: { icon: React.ReactNode, label: string, value: string, color: 'blue' | 'teal' | 'purple' | 'red' }) {
  const colors = {
    blue: 'bg-blue-50 text-blue-600',
    teal: 'bg-teal-50 text-teal-600',
    purple: 'bg-purple-50 text-purple-600',
    red: 'bg-red-50 text-red-600',
  };

  return (
    <Card className="p-6">
      <div className="flex items-center gap-4">
        <div className={cn("w-12 h-12 rounded-xl flex items-center justify-center", colors[color])}>
          {icon}
        </div>
        <div className="text-left">
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="text-2xl font-bold text-slate-900">{value}</p>
        </div>
      </div>
    </Card>
  );
}

function QuickAction({ icon, label, description, onClick, color }: { icon: React.ReactNode, label: string, description: string, onClick: () => void, color: 'teal' | 'blue' }) {
  const colors = {
    teal: 'hover:border-teal-200 hover:bg-teal-50 text-teal-600',
    blue: 'hover:border-blue-200 hover:bg-blue-50 text-blue-600',
  };

  return (
    <button 
      onClick={onClick}
      className={cn(
        "flex flex-col items-start p-4 rounded-xl border border-slate-100 transition-all text-left group",
        colors[color]
      )}
    >
      <div className="mb-3 p-2 rounded-lg bg-slate-50 group-hover:bg-white transition-colors">
        {icon}
      </div>
      <h3 className="font-bold text-slate-900">{label}</h3>
      <p className="text-xs text-slate-500">{description}</p>
    </button>
  );
}

function LoginScreen({ onLogin }: { onLogin: (org: Organization) => void }) {
  const [formData, setFormData] = useState<Organization>({
    name: '',
    role: 'nurse',
    phoneNumber: '',
    idNumber: '',
    institutionName: '',
    institutionEmail: '',
    institutionType: 'health center'
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};
    if (!formData.name) newErrors.name = 'Name is required';
    if (!formData.phoneNumber || !/^\d{10}$/.test(formData.phoneNumber)) newErrors.phoneNumber = 'Phone must be 10 digits';
    if (!formData.idNumber || !/^\d{16}$/.test(formData.idNumber)) newErrors.idNumber = 'ID must be 16 digits';
    if (!formData.institutionName) newErrors.institutionName = 'Institution name is required';
    if (!formData.institutionEmail || !formData.institutionEmail.includes('@')) newErrors.institutionEmail = 'Valid email is required';

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    onLogin(formData);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <Card className="w-full max-w-md p-8 space-y-8">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-teal-100 text-teal-600 rounded-2xl mb-4">
            <Pill size={32} />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">MedRemind Login</h1>
          <p className="text-slate-500">Select your role and institution to continue</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input 
            label="Your Name" 
            placeholder="e.g. Dr. Felix" 
            value={formData.name} 
            onChange={e => setFormData({ ...formData, name: e.target.value })} 
            error={errors.name}
          />
          
          <Select 
            label="Your Role" 
            value={formData.role} 
            onChange={e => setFormData({ ...formData, role: e.target.value as UserRole })}
            options={[
              { value: 'nurse', label: 'Nurse' },
              { value: 'doctor', label: 'Doctor' },
              { value: 'pharmacist', label: 'Pharmacist' },
            ]}
          />

          <Input 
            label="Phone Number" 
            placeholder="10 digits" 
            value={formData.phoneNumber} 
            onChange={e => setFormData({ ...formData, phoneNumber: e.target.value })} 
            error={errors.phoneNumber}
          />

          <Input 
            label="ID Number" 
            placeholder="16 digits" 
            value={formData.idNumber} 
            onChange={e => setFormData({ ...formData, idNumber: e.target.value })} 
            error={errors.idNumber}
          />

          <Input 
            label="Institution Name" 
            value={formData.institutionName} 
            onChange={e => setFormData({ ...formData, institutionName: e.target.value })} 
            error={errors.institutionName}
          />

          <Input 
            label="Institution Email" 
            type="email"
            value={formData.institutionEmail} 
            onChange={e => setFormData({ ...formData, institutionEmail: e.target.value })} 
            error={errors.institutionEmail}
          />

          <Select 
            label="Institution Type" 
            value={formData.institutionType} 
            onChange={e => setFormData({ ...formData, institutionType: e.target.value as InstitutionType })}
            options={[
              { value: 'poste de sante', label: 'Poste de Sante' },
              { value: 'health center', label: 'Health Center' },
              { value: 'hospital', label: 'Hospital' },
              { value: 'pharmacy', label: 'Pharmacy' },
              { value: 'clinic', label: 'Clinic' },
            ]}
          />

          <Button type="submit" className="w-full py-3 text-lg mt-6">
            Access System
          </Button>
        </form>
      </Card>
    </div>
  );
}
