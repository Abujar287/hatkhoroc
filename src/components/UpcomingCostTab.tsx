import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Clock,
  Plus,
  BellRing,
  Trash2,
  Edit3,
  Search,
  Check,
  X,
  RotateCcw,
  Zap
} from 'lucide-react';
import { CostTask } from '../types';
import { ModalPortal } from './Modals';
import { initAudioUnlock } from '../utils/taskAlarmManager';
import { normalizeDate, normalizeTime, formatTime12h, formatNumberLocale } from '../utils/dateUtils';

interface TaskTabProps {
  tasks: CostTask[];
  onAddTask: (task: Omit<CostTask, 'id' | 'createdAt'>) => void;
  onUpdateTask: (task: CostTask) => void;
  onDeleteTask: (taskId: string) => void;
  onConvertTaskToExpense: (task: CostTask) => void;
  t: (en: string, bn: string) => string;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  currentUser: { username: string; displayName?: string } | null;
  categories?: string[];
  lang: 'en' | 'bn';
}

export const UpcomingCostTab: React.FC<TaskTabProps> = React.memo(({
  tasks,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  onConvertTaskToExpense,
  t,
  showToast,
  currentUser,
  categories = [],
  lang
}) => {
  const [filterStatus] = useState<'pending' | 'due' | 'upcoming' | 'completed' | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingTask, setEditingTask] = useState<CostTask | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<CostTask | null>(null);
  const [selectedTaskForAction, setSelectedTaskForAction] = useState<CostTask | null>(null);

  // Form states
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState(() => normalizeDate(new Date()));
  const [dueTime, setDueTime] = useState('09:00');
  const [category, setCategory] = useState(categories[0] || 'Uncategorized');
  const [priority, setPriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [reminderDaysBefore, setReminderDaysBefore] = useState<number>(1);
  const [autoNotify, setAutoNotify] = useState(true);
  const [notes, setNotes] = useState('');

  const todayStr = useMemo(() => normalizeDate(new Date()), []);

  useEffect(() => {
    initAudioUnlock();
  }, []);

  const openFormModal = (taskToEdit?: CostTask) => {
    initAudioUnlock();
    if (taskToEdit) {
      setEditingTask(taskToEdit);
      setTitle(taskToEdit.title);
      setAmount(taskToEdit.amount.toString());
      setDueDate(taskToEdit.dueDate);
      setDueTime(taskToEdit.dueTime || '09:00');
      setCategory(taskToEdit.category);
      setPriority(taskToEdit.priority);
      setReminderDaysBefore(taskToEdit.reminderDaysBefore ?? 1);
      setAutoNotify(taskToEdit.autoNotify ?? true);
      setNotes(taskToEdit.notes || '');
    } else {
      setEditingTask(null);
      setTitle('');
      setAmount('');
      setDueDate(normalizeDate(new Date()));
      setDueTime('09:00');
      setCategory(categories[0] || 'Uncategorized');
      setPriority('medium');
      setReminderDaysBefore(1);
      setAutoNotify(true);
      setNotes('');
    }
    setShowAddModal(true);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast(t('Please enter task name', 'টাস্কের নাম লিখুন'), 'error');
      return;
    }
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      showToast(t('Please enter valid amount', 'সঠিক খরচের পরিমাণ লিখুন'), 'error');
      return;
    }

    if (editingTask) {
      onUpdateTask({
        ...editingTask,
        title: title.trim(),
        amount: parsedAmount,
        dueDate,
        dueTime,
        category,
        priority,
        reminderDaysBefore,
        autoNotify,
        notes: notes.trim()
      });
      showToast(t('Task updated successfully', 'টাস্ক আপডেট হয়েছে'), 'success');
    } else {
      onAddTask({
        title: title.trim(),
        amount: parsedAmount,
        dueDate,
        dueTime,
        category,
        priority,
        reminderDaysBefore,
        autoNotify: true,
        notes: notes.trim(),
        status: 'pending',
        createdBy: currentUser?.username || 'user'
      });
      showToast(t('New task reminder saved!', 'নতুন টাস্ক রিমাইন্ডার সেভ হয়েছে!'), 'success');
    }

    setShowAddModal(false);
  };

  // Filter & Sort tasks: Closest due date & time shown at the top!
  const filteredTasks = useMemo(() => {
    return tasks.filter(task => {
      const matchesSearch = task.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (task.notes && task.notes.toLowerCase().includes(searchQuery.toLowerCase())) ||
        task.category.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesCategory = selectedCategory === 'all' || task.category === selectedCategory;

      let matchesStatus = true;
      if (filterStatus === 'pending') {
        matchesStatus = task.status === 'pending';
      } else if (filterStatus === 'due') {
        matchesStatus = task.status === 'pending' && task.dueDate <= todayStr;
      } else if (filterStatus === 'upcoming') {
        matchesStatus = task.status === 'pending' && task.dueDate > todayStr;
      } else if (filterStatus === 'completed') {
        matchesStatus = task.status === 'completed' || task.status === 'paid';
      }

      return matchesSearch && matchesCategory && matchesStatus;
    }).sort((a, b) => {
      const isDoneA = a.status === 'completed' || a.status === 'paid';
      const isDoneB = b.status === 'completed' || b.status === 'paid';

      // Pending tasks come first, completed tasks go to the bottom
      if (!isDoneA && isDoneB) return -1;
      if (isDoneA && !isDoneB) return 1;

      // Combine date and time for precise chronological ordering (closest upcoming first)
      const timeA = a.dueTime ? normalizeTime(a.dueTime) : '00:00';
      const timeB = b.dueTime ? normalizeTime(b.dueTime) : '00:00';
      const dateTimeA = `${a.dueDate} ${timeA}`;
      const dateTimeB = `${b.dueDate} ${timeB}`;

      if (!isDoneA && !isDoneB) {
        // Pending: Closest upcoming date/time at the top (ascending order)
        return dateTimeA.localeCompare(dateTimeB);
      }

      // Paid/Completed: Most recent at top of completed list
      return dateTimeB.localeCompare(dateTimeA);
    });
  }, [tasks, searchQuery, selectedCategory, filterStatus, todayStr]);

  // Statistics calculation
  const stats = useMemo(() => {
    let pendingCount = 0;
    let dueTodayOrOverdueCount = 0;
    let dueTodayOrOverdueAmount = 0;
    let upcomingCount = 0;
    let upcomingAmount = 0;
    let completedAmount = 0;
    let completedCount = 0;

    tasks.forEach(task => {
      const isDone = task.status === 'completed' || task.status === 'paid';
      if (!isDone) {
        pendingCount++;
        if (task.dueDate <= todayStr) {
          dueTodayOrOverdueCount++;
          dueTodayOrOverdueAmount += task.amount;
        } else {
          upcomingCount++;
          upcomingAmount += task.amount;
        }
      } else {
        completedCount++;
        completedAmount += task.amount;
      }
    });

    return {
      pendingCount,
      dueTodayOrOverdueCount,
      dueTodayOrOverdueAmount,
      upcomingCount,
      upcomingAmount,
      completedCount,
      completedAmount,
      totalPendingAmount: dueTodayOrOverdueAmount + upcomingAmount
    };
  }, [tasks, todayStr]);

  // Helper date distance text
  const getDaysDifferenceText = (targetDateStr: string) => {
    const clean = normalizeDate(targetDateStr);
    const [y, m, d] = clean.split('-').map(Number);
    const target = !isNaN(y) && !isNaN(m) && !isNaN(d) ? new Date(y, m - 1, d) : new Date(targetDateStr);
    const today = new Date();
    target.setHours(0, 0, 0, 0);
    today.setHours(0, 0, 0, 0);
    const diffTime = target.getTime() - today.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return t('Due Today', 'আজকের দিন');
    if (diffDays === 1) return t('Tomorrow', 'আগামীকাল');
    if (diffDays > 1) return t(`In ${diffDays} days`, `${diffDays} দিন বাকি`);
    if (diffDays === -1) return t('1 day overdue', '১ দিন পার');
    return t(`${Math.abs(diffDays)} days overdue`, `${Math.abs(diffDays)} দিন পার`);
  };

  return (
    <div className="w-full flex flex-col space-y-3 pb-28 p-2 md:p-4">

      {/* Summary Statistics Card: Total Due, Due Today, Due Count in 1 Row */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-[#1B1F26]/80 backdrop-blur-md p-2.5 sm:p-3 rounded-2xl border border-white/[0.09] shadow-lg shadow-black/25 flex flex-col items-center justify-center text-center">
          <span className="text-[9.5px] sm:text-[10px] font-bold text-zinc-400 uppercase tracking-tight truncate w-full">
            Total Due
          </span>
          <span className="text-xs sm:text-base font-black text-amber-300 tabular-nums truncate w-full mt-0.5">
            {formatNumberLocale(stats.totalPendingAmount, lang)}
          </span>
        </div>
        <div className="bg-[#1B1F26]/80 backdrop-blur-md p-2.5 sm:p-3 rounded-2xl border border-rose-500/25 shadow-lg shadow-black/25 flex flex-col items-center justify-center text-center">
          <span className="text-[9.5px] sm:text-[10px] font-bold text-zinc-400 uppercase tracking-tight truncate w-full">
            Due Today
          </span>
          <span className="text-xs sm:text-base font-black text-[#FF6B4A] tabular-nums truncate w-full mt-0.5">
            {formatNumberLocale(stats.dueTodayOrOverdueAmount, lang)}
          </span>
        </div>
        <div className="bg-[#1B1F26]/80 backdrop-blur-md p-2.5 sm:p-3 rounded-2xl border border-emerald-500/25 shadow-lg shadow-black/25 flex flex-col items-center justify-center text-center">
          <span className="text-[9.5px] sm:text-[10px] font-bold text-zinc-400 uppercase tracking-tight truncate w-full">
            Due Count
          </span>
          <span className="text-xs sm:text-base font-black text-emerald-400 tabular-nums truncate w-full mt-0.5">
            {formatNumberLocale(stats.pendingCount, lang)}
          </span>
        </div>
      </div>

      {/* Single Row: Search Task | All Category | Add Task */}
      <div className="bg-[#1B1F26]/80 backdrop-blur-md p-2 rounded-xl border border-white/[0.09] flex items-center gap-1.5 sm:gap-2 shadow-lg shadow-black/25">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search task..."
            className="w-full min-h-[36px] pl-8 pr-6 py-1 text-[11px] sm:text-xs bg-black/30 text-zinc-100 rounded-xl border border-white/10 focus:outline-none focus:bg-black/45 focus:border-teal-400 placeholder:text-zinc-500 font-medium"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <select
          value={selectedCategory}
          onChange={e => setSelectedCategory(e.target.value)}
          className="w-[100px] sm:w-[140px] min-h-[36px] px-1.5 sm:px-2.5 py-1 text-[11px] sm:text-xs bg-black/30 text-zinc-100 rounded-xl border border-white/10 font-semibold focus:outline-none focus:bg-black/45 focus:border-teal-400 shrink-0 cursor-pointer truncate"
        >
          <option value="all">All Category</option>
          {categories.map(cat => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => openFormModal()}
          className="min-h-[36px] flex items-center gap-1 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-[#0D9488] hover:bg-[#14B8A6] text-white font-black text-[11px] sm:text-xs transition-all shadow-sm active:scale-95 cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5 stroke-[3]" />
          <span>Add Task</span>
        </button>
      </div>

      {/* MOBILE-FIT TASK TABLE (Task name | Category | Target Date time | Amount) */}
      {filteredTasks.length === 0 ? (
        <div className="bg-[#1B1F26]/80 backdrop-blur-md rounded-2xl border border-white/[0.09] p-6 text-center flex flex-col items-center justify-center my-2 shadow-lg shadow-black/25">
          <Clock className="w-6 h-6 text-teal-400 mb-2" />
          <p className="text-xs font-bold text-zinc-300">No task reminders found</p>
          <button
            type="button"
            onClick={() => openFormModal()}
            className="mt-3 px-3 py-1.5 bg-[#0D9488] hover:bg-[#14B8A6] text-white font-bold text-xs rounded-lg shadow-sm cursor-pointer"
          >
            + Add Task
          </button>
        </div>
      ) : (
        <div className="bg-[#1B1F26]/80 backdrop-blur-md rounded-2xl border border-white/[0.09] overflow-hidden shadow-lg shadow-black/25">
          <table className="w-full table-fixed text-left border-collapse">
            <thead>
              <tr className="bg-white/[0.04] text-zinc-400 border-b border-white/[0.08]">
                <th scope="col" className="w-[32%] py-2 px-1.5 sm:px-3 text-[9px] sm:text-[10px] font-black uppercase tracking-wider border-r border-white/[0.08]">
                  Task name
                </th>
                <th scope="col" className="w-[22%] py-2 px-1.5 sm:px-2.5 text-[9px] sm:text-[10px] font-black uppercase tracking-wider">
                  Category
                </th>
                <th scope="col" className="w-[26%] py-2 px-1.5 sm:px-2.5 text-[9px] sm:text-[10px] font-black uppercase tracking-wider">
                  Target Date time
                </th>
                <th scope="col" className="w-[20%] py-2 px-1.5 sm:px-3 text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-right">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07] text-[10px] sm:text-xs text-zinc-100">
              {filteredTasks.map(task => {
                const isDone = task.status === 'completed' || task.status === 'paid';
                const isOverdue = !isDone && task.dueDate < todayStr;
                const isToday = !isDone && task.dueDate === todayStr;
                const isDueNow = (isToday || isOverdue) && !isDone;

                return (
                  <tr
                    key={task.id}
                    onClick={() => setSelectedTaskForAction(task)}
                    className={`cursor-pointer transition-colors ${
                      isDone
                        ? 'bg-white/[0.02] opacity-60 hover:bg-white/[0.05]'
                        : isDueNow
                        ? 'bg-rose-500/10 hover:bg-rose-500/15'
                        : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    {/* 1. Task name */}
                    <td className="py-2 px-1.5 sm:px-3 border-r border-white/[0.08]">
                      <span className={`font-bold text-[10px] sm:text-xs leading-tight break-words block ${
                        isDone ? 'line-through text-zinc-500' : 'text-zinc-100'
                      }`}>
                        {task.title}
                      </span>
                    </td>

                    {/* 2. Category */}
                    <td className="py-2 px-1.5 sm:px-2.5">
                      <span className={`text-[9.5px] sm:text-[11px] font-medium leading-tight break-words block ${
                        isDueNow ? 'text-rose-300' : 'text-zinc-400'
                      }`}>
                        {task.category}
                      </span>
                    </td>

                    {/* 3. Target Date time */}
                    <td className="py-2 px-1.5 sm:px-2.5 tabular-nums">
                      <div className="leading-tight">
                        <span className={`block text-[9.5px] sm:text-[11px] font-semibold ${
                          isDueNow ? 'text-rose-300' : 'text-zinc-200'
                        }`}>
                          {task.dueDate}
                        </span>
                        {task.dueTime && (
                          <span className="block text-[9px] sm:text-[10px] font-medium text-amber-300">
                            {formatTime12h(task.dueTime)}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* 4. Amount */}
                    <td className="py-2 px-1.5 sm:px-3 text-right">
                      <span className={`text-[10px] sm:text-xs font-extrabold tabular-nums ${
                        isDone
                          ? 'text-zinc-500'
                          : isDueNow
                          ? 'text-[#FF6B4A]'
                          : 'text-amber-300'
                      }`}>
                        {task.amount.toLocaleString()}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TASK CLICK ACTION POPUP (Edit / Delete / Pay Now) */}
      <AnimatePresence>
      {selectedTaskForAction && (
        <ModalPortal>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-4"
            onClick={() => setSelectedTaskForAction(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-xs sm:max-w-sm rounded-2xl shadow-2xl shadow-black/60 border border-white/10 overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
              <div className="px-4 py-3 bg-white/[0.04] border-b border-white/[0.08] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <BellRing className="w-4 h-4 text-teal-400 shrink-0" />
                  <h3 className="text-xs sm:text-sm font-bold text-zinc-100 truncate">
                    {selectedTaskForAction.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTaskForAction(null)}
                  className="w-7 h-7 rounded-full bg-white/[0.06] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.12] flex items-center justify-center cursor-pointer border border-white/10 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3 text-xs">
                <div className="bg-white/[0.04] rounded-xl p-3 border border-white/[0.08] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">Category</span>
                    <span className="font-bold text-zinc-100">{selectedTaskForAction.category}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">Target Date & Time</span>
                    <span className="font-semibold text-amber-300 tabular-nums">
                      {selectedTaskForAction.dueDate}
                      {selectedTaskForAction.dueTime ? ` (${formatTime12h(selectedTaskForAction.dueTime)})` : ''}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">Amount</span>
                    <span className="font-black text-sm text-[#FF6B4A] tabular-nums">
                      {selectedTaskForAction.amount.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">Status</span>
                    <span className="font-bold text-emerald-400">
                      {selectedTaskForAction.status === 'completed' || selectedTaskForAction.status === 'paid'
                        ? 'Paid'
                        : getDaysDifferenceText(selectedTaskForAction.dueDate)}
                    </span>
                  </div>
                  {selectedTaskForAction.notes && (
                    <div className="pt-1.5 border-t border-white/[0.08] text-zinc-400 text-[11px]">
                      {selectedTaskForAction.notes}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  {selectedTaskForAction.status === 'pending' ? (
                    <button
                      type="button"
                      onClick={() => {
                        const tObj = selectedTaskForAction;
                        setSelectedTaskForAction(null);
                        onConvertTaskToExpense(tObj);
                      }}
                      className="py-2 px-2 rounded-xl bg-[#0D9488] hover:bg-[#14B8A6] text-white font-black text-xs flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>Pay Now</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const tObj = selectedTaskForAction;
                        setSelectedTaskForAction(null);
                        onUpdateTask({ ...tObj, status: 'pending' });
                      }}
                      className="py-2 px-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Unpaid</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      const tObj = selectedTaskForAction;
                      setSelectedTaskForAction(null);
                      openFormModal(tObj);
                    }}
                    className="py-2 px-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-100 border border-white/10 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const tObj = selectedTaskForAction;
                      setSelectedTaskForAction(null);
                      setTaskToDelete(tObj);
                    }}
                    className="py-2 px-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </ModalPortal>
      )}
      </AnimatePresence>

      {/* ADD / EDIT TASK MODAL */}
      <AnimatePresence>
      {showAddModal && (
        <ModalPortal>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={() => setShowAddModal(false)}
            className="fixed inset-0 z-[999999] flex items-center justify-center p-3 bg-black/65 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={e => e.stopPropagation()}
              className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 border border-white/10 rounded-2xl shadow-2xl shadow-black/60 w-full max-w-md overflow-hidden"
            >
            
            {/* Modal Header */}
            <div className="px-5 py-4 bg-white/[0.04] border-b border-white/[0.08] flex items-center justify-between text-zinc-100">
              <div className="flex items-center gap-2">
                <BellRing className="w-5 h-5 text-teal-400" />
                <h2 className="text-base font-bold text-zinc-100">
                  {editingTask ? t('Edit Task Reminder', 'টাস্ক এডিট করুন') : t('Add Cost Task', 'নতুন খরচের টাস্ক')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-lg hover:bg-white/[0.1] text-zinc-400 hover:text-zinc-100 transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleFormSubmit} className="p-4 space-y-3.5 max-h-[80vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-1">
                  Task Name *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="e.g., Electricity Bill, Rent"
                  className="w-full px-3 py-2 text-sm bg-black/30 text-zinc-100 rounded-xl border border-white/10 focus:outline-none focus:bg-black/45 focus:border-teal-400 placeholder:text-zinc-500 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1">
                    Amount *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-sm bg-black/30 text-zinc-100 rounded-xl border border-white/10 focus:outline-none focus:bg-black/45 focus:border-teal-400 placeholder:text-zinc-500 font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={e => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-black/30 text-zinc-100 rounded-xl border border-white/10 focus:outline-none focus:bg-black/45 focus:border-teal-400 font-medium"
                  >
                    {categories.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1">
                    Target Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={e => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-black/30 text-zinc-100 rounded-xl border border-white/10 focus:outline-none focus:bg-black/45 focus:border-teal-400 font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1">
                    Alarm Time
                  </label>
                  <input
                    type="time"
                    value={dueTime}
                    onChange={e => setDueTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-black/30 text-zinc-100 rounded-xl border border-white/10 focus:outline-none focus:bg-black/45 focus:border-teal-400 font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={e => setPriority(e.target.value as any)}
                    className="w-full px-3 py-2 text-sm bg-black/30 text-zinc-100 rounded-xl border border-white/10 focus:outline-none focus:bg-black/45 focus:border-teal-400 font-medium"
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1">
                    Remind Before
                  </label>
                  <select
                    value={reminderDaysBefore}
                    onChange={e => setReminderDaysBefore(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm bg-black/30 text-zinc-100 rounded-xl border border-white/10 focus:outline-none focus:bg-black/45 focus:border-teal-400 font-medium"
                  >
                    <option value={0}>Same day</option>
                    <option value={1}>1 Day Before</option>
                    <option value={2}>2 Days Before</option>
                    <option value={3}>3 Days Before</option>
                    <option value={7}>1 Week Before</option>
                  </select>
                </div>
              </div>



              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-1">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Optional details..."
                  className="w-full px-3 py-2 text-sm bg-black/30 text-zinc-100 rounded-xl border border-white/10 focus:outline-none focus:bg-black/45 focus:border-teal-400 placeholder:text-zinc-500 font-medium"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 text-xs font-semibold border border-white/10 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#14B8A6] text-white text-xs font-bold shadow-md cursor-pointer"
                >
                  {editingTask ? 'Update Task' : 'Save Task'}
                </button>
              </div>

            </form>
          </motion.div>
        </motion.div>
        </ModalPortal>
      )}
      </AnimatePresence>

      {/* DELETE CONFIRMATION MODAL */}
      <AnimatePresence>
      {taskToDelete && (
        <ModalPortal>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-4"
            onClick={() => setTaskToDelete(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-[320px] rounded-2xl p-4 shadow-2xl shadow-black/60 relative border border-white/10 text-center space-y-3 my-auto"
              onClick={e => e.stopPropagation()}
            >
              <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-400 border border-rose-500/25 flex items-center justify-center mx-auto">
                <Trash2 className="w-5 h-5" />
              </div>

              <div>
                <h3 className="text-sm font-bold text-zinc-100">
                  Delete Task Reminder?
                </h3>
                <p className="text-xs text-amber-300 mt-1 font-semibold truncate">
                  "{taskToDelete.title}" · {taskToDelete.amount.toLocaleString()}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setTaskToDelete(null)}
                  className="py-2 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteTask(taskToDelete.id);
                    setTaskToDelete(null);
                    showToast('Task deleted', 'info');
                  }}
                  className="py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </motion.div>
        </ModalPortal>
      )}
      </AnimatePresence>

    </div>
  );
});
