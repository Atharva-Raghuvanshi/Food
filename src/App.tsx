/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, Component, ReactNode } from 'react';
import { 
  Search,
  Plus,
  X,
  Send, 
  User, 
  Bot, 
  Settings, 
  BarChart2, 
  RotateCcw, 
  Trash2, 
  ChevronLeft,
  Info,
  Flame,
  Utensils,
  Target,
  FileText,
  Save,
  Droplets,
  LogOut,
  LogIn,
  Clock
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
} from 'chart.js';
import { Line, Pie, Bar } from 'react-chartjs-2';
import { GoogleGenAI, Type, GenerateContentResponse } from "@google/genai";
import { auth, db, googleProvider } from './firebase';
import { 
  signInWithPopup, 
  signOut, 
  onAuthStateChanged, 
  User as FirebaseUser 
} from 'firebase/auth';
import { 
  doc, 
  setDoc, 
  getDoc, 
  collection, 
  onSnapshot, 
  query, 
  orderBy, 
  deleteDoc,
  writeBatch,
  getDocFromServer
} from 'firebase/firestore';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement
);

// --- Types ---

interface UserData {
  name: string;
  age: number;
  gender: 'male' | 'female';
  height: number;
  weight: number;
  activityLevel: 'sedentary' | 'light' | 'moderate' | 'active' | 'extra';
  tdee: number;
  points: number;
  level: number;
  streak: number;
  lastLogDate: string | null;
  isFasting: boolean;
  fastingStart: number | null;
}

const DEFAULT_USER: UserData = {
  name: 'User',
  age: 25,
  gender: 'male',
  height: 170,
  weight: 70,
  activityLevel: 'sedentary',
  tdee: 2000,
  points: 0,
  level: 1,
  streak: 0,
  lastLogDate: null,
  isFasting: false,
  fastingStart: null
};

interface FoodItem {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  unit: string;
}

interface LogEntry {
  id: string;
  timestamp: number;
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  quantity: number;
}

interface WaterLog {
  id: string;
  timestamp: number;
  amount: number; // in ml
}

interface FastingLog {
  id: string;
  startTime: number;
  endTime: number;
  duration: number; // in minutes
}

interface Message {
  id: string;
  type: 'user' | 'bot';
  text: string;
  timestamp: number;
}

// --- Error Handling ---

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// --- Constants & Data ---

const FOOD_LIBRARY: Record<string, FoodItem> = {
  "chapati": { kcal: 75, protein: 2.5, carbs: 15, fat: 0.5, unit: "piece" },
  "phulka": { kcal: 60, protein: 2, carbs: 12, fat: 0, unit: "piece" },
  "paratha": { kcal: 150, protein: 3, carbs: 25, fat: 5, unit: "piece" },
  "stuffed paratha": { kcal: 250, protein: 5, carbs: 35, fat: 10, unit: "piece" },
  "puri": { kcal: 100, protein: 2, carbs: 12, fat: 6, unit: "piece" },
  "naan": { kcal: 260, protein: 8, carbs: 45, fat: 5, unit: "piece" },
  "pav": { kcal: 120, protein: 3, carbs: 22, fat: 2, unit: "piece" },
  "egg": { kcal: 70, protein: 6, carbs: 0.5, fat: 5, unit: "whole" },
  "egg white": { kcal: 17, protein: 4, carbs: 0.2, fat: 0, unit: "piece" },
  "paneer": { kcal: 265, protein: 18, carbs: 4, fat: 20, unit: "100g" },
  "dal tadka": { kcal: 150, protein: 7, carbs: 20, fat: 5, unit: "bowl" },
  "dal makhani": { kcal: 250, protein: 9, carbs: 25, fat: 15, unit: "bowl" },
  "masoor dal": { kcal: 120, protein: 8, carbs: 18, fat: 2, unit: "bowl" },
  "soya chunks": { kcal: 170, protein: 26, carbs: 15, fat: 0.5, unit: "50g" },
  "chicken breast": { kcal: 165, protein: 31, carbs: 0, fat: 3.6, unit: "100g" },
  "amul gold": { kcal: 150, protein: 8, carbs: 12, fat: 8, unit: "250ml" },
  "amul taaza": { kcal: 120, protein: 8, carbs: 12, fat: 4.5, unit: "250ml" },
  "amul curd": { kcal: 60, protein: 3, carbs: 4, fat: 4, unit: "100g" },
  "chaas": { kcal: 40, protein: 2, carbs: 4, fat: 2, unit: "glass" },
  "buttermilk": { kcal: 40, protein: 2, carbs: 4, fat: 2, unit: "glass" },
  "kadhai doodh": { kcal: 200, protein: 8, carbs: 25, fat: 8, unit: "glass" },
  "maggi": { kcal: 310, protein: 7, carbs: 45, fat: 12, unit: "pack" },
  "samosa": { kcal: 250, protein: 4, carbs: 30, fat: 15, unit: "piece" },
  "poha": { kcal: 250, protein: 4, carbs: 45, fat: 6, unit: "plate" },
  "upma": { kcal: 250, protein: 5, carbs: 40, fat: 8, unit: "plate" },
  "idli": { kcal: 60, protein: 2, carbs: 12, fat: 0.5, unit: "piece" },
  "medu vada": { kcal: 150, protein: 3, carbs: 15, fat: 10, unit: "piece" },
  "rice": { kcal: 200, protein: 4, carbs: 45, fat: 0.5, unit: "cup" },
  "ghee": { kcal: 45, protein: 0, carbs: 0, fat: 5, unit: "tsp" },
  "butter": { kcal: 35, protein: 0, carbs: 0, fat: 4, unit: "tsp" },
  "almonds": { kcal: 7, protein: 0.25, carbs: 0.2, fat: 0.6, unit: "piece" },
  "walnuts": { kcal: 26, protein: 0.6, carbs: 0.5, fat: 2.5, unit: "piece" },
  "raisins": { kcal: 2, protein: 0.02, carbs: 0.5, fat: 0, unit: "piece" },
  "aloo pyaaz paratha": { kcal: 280, protein: 6, carbs: 40, fat: 12, unit: "piece" },
  "boiled sprouts": { kcal: 100, protein: 8, carbs: 15, fat: 0.5, unit: "bowl" },
  "bread": { kcal: 70, protein: 2, carbs: 14, fat: 1, unit: "slice" },
  "jam": { kcal: 50, protein: 0, carbs: 13, fat: 0, unit: "tbsp" },
  "pav bhaji": { kcal: 450, protein: 10, carbs: 60, fat: 18, unit: "plate" },
  "bournvita milk": { kcal: 180, protein: 8, carbs: 25, fat: 6, unit: "glass" },
  "aloo puri": { kcal: 350, protein: 6, carbs: 45, fat: 18, unit: "plate" },
  "methi paratha": { kcal: 180, protein: 5, carbs: 25, fat: 7, unit: "piece" },
  "dahi": { kcal: 60, protein: 3, carbs: 4, fat: 4, unit: "bowl" },
  "idli sambhar": { kcal: 220, protein: 8, carbs: 40, fat: 2, unit: "plate" },
  "boiled egg": { kcal: 70, protein: 6, carbs: 0.5, fat: 5, unit: "piece" },
  "banana": { kcal: 105, protein: 1.3, carbs: 27, fat: 0.3, unit: "piece" },
  "chhole bhature": { kcal: 600, protein: 15, carbs: 70, fat: 30, unit: "plate" },
  "rajma": { kcal: 150, protein: 8, carbs: 25, fat: 5, unit: "bowl" },
  "kofta": { kcal: 250, protein: 6, carbs: 20, fat: 18, unit: "bowl" },
  "roti": { kcal: 75, protein: 2.5, carbs: 15, fat: 0.5, unit: "piece" },
  "mix raita": { kcal: 80, protein: 4, carbs: 6, fat: 5, unit: "bowl" },
  "salad": { kcal: 30, protein: 1, carbs: 6, fat: 0, unit: "bowl" },
  "kadhi pakoda": { kcal: 250, protein: 8, carbs: 25, fat: 15, unit: "bowl" },
  "aloo jeera": { kcal: 150, protein: 2, carbs: 20, fat: 8, unit: "bowl" },
  "boondi raita": { kcal: 120, protein: 4, carbs: 10, fat: 8, unit: "bowl" },
  "seasonal veg": { kcal: 120, protein: 3, carbs: 15, fat: 6, unit: "bowl" },
  "lal masoor daal": { kcal: 120, protein: 8, carbs: 18, fat: 2, unit: "bowl" },
  "jeera raita": { kcal: 70, protein: 4, carbs: 5, fat: 4, unit: "bowl" },
  "kaale chane": { kcal: 180, protein: 10, carbs: 25, fat: 5, unit: "bowl" },
  "fried mirchi": { kcal: 50, protein: 0.5, carbs: 2, fat: 5, unit: "piece" },
  "chhole": { kcal: 180, protein: 9, carbs: 25, fat: 6, unit: "bowl" },
  "mix daal": { kcal: 140, protein: 8, carbs: 20, fat: 4, unit: "bowl" },
  "fried rice": { kcal: 300, protein: 6, carbs: 50, fat: 10, unit: "plate" },
  "sambhar": { kcal: 100, protein: 4, carbs: 15, fat: 3, unit: "bowl" },
  "mix veg": { kcal: 150, protein: 4, carbs: 18, fat: 8, unit: "bowl" },
  "sandwich": { kcal: 250, protein: 8, carbs: 30, fat: 12, unit: "piece" },
  "red sauce pasta": { kcal: 350, protein: 10, carbs: 50, fat: 12, unit: "plate" },
  "fruit chaat": { kcal: 120, protein: 1, carbs: 30, fat: 0.5, unit: "bowl" },
  "aloo sabji": { kcal: 150, protein: 2, carbs: 20, fat: 8, unit: "bowl" },
  "kheer": { kcal: 200, protein: 5, carbs: 30, fat: 8, unit: "bowl" },
  "sev tamatar sabji": { kcal: 220, protein: 5, carbs: 15, fat: 18, unit: "bowl" },
  "chana daal": { kcal: 160, protein: 9, carbs: 22, fat: 5, unit: "bowl" },
  "gulaab jamun": { kcal: 150, protein: 2, carbs: 25, fat: 6, unit: "piece" },
  "arhar daal": { kcal: 130, protein: 8, carbs: 18, fat: 4, unit: "bowl" },
  "biryani": { kcal: 400, protein: 12, carbs: 60, fat: 15, unit: "plate" },
  "manchurian": { kcal: 280, protein: 6, carbs: 35, fat: 14, unit: "plate" },
  "ice cream": { kcal: 200, protein: 4, carbs: 25, fat: 10, unit: "scoop" },
  "kadhai paneer": { kcal: 300, protein: 15, carbs: 10, fat: 25, unit: "bowl" },
  "egg curry": { kcal: 250, protein: 14, carbs: 8, fat: 18, unit: "bowl" }
};

// --- Helper Functions ---

const calculateTDEE = (weight: number, height: number, age: number, gender: 'male' | 'female', activityLevel: string) => {
  // Mifflin-St Jeor Equation
  const bmr = gender === 'male' 
    ? (10 * weight) + (6.25 * height) - (5 * age) + 5
    : (10 * weight) + (6.25 * height) - (5 * age) - 161;
  
  const multipliers: Record<string, number> = {
    sedentary: 1.2,
    light: 1.375,
    moderate: 1.55,
    active: 1.725,
    extra: 1.9
  };

  const multiplier = multipliers[activityLevel] || 1.2;
  return Math.round(bmr * multiplier);
};

// --- Main Component ---

export default function App() {
  const [user, setUser] = useState<UserData>(DEFAULT_USER);
  const [showSetup, setShowSetup] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [waterLogs, setWaterLogs] = useState<WaterLog[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [view, setView] = useState<'chat' | 'dashboard' | 'settings' | 'fasting'>('chat');
  const [isProcessing, setIsProcessing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [selectedItems, setSelectedItems] = useState<Record<string, { item: FoodItem, quantity: number }>>({});
  const [suggestionIndex, setSuggestionIndex] = useState(-1);
  const [fastingLogs, setFastingLogs] = useState<FastingLog[]>([]);
  const [fastingTime, setFastingTime] = useState<number>(0);
  const [confirmModal, setConfirmModal] = useState<{
    show: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    type: 'danger' | 'warning';
  }>({
    show: false,
    title: '',
    message: '',
    onConfirm: () => {},
    type: 'warning'
  });
  
  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatSessionRef = useRef<any>(null);

  // --- Gamification & Fasting Logic ---

  const awardPoints = (amount: number, reason: string) => {
    const newPoints = user.points + amount;
    const newLevel = Math.floor(newPoints / 1000) + 1;
    
    if (newLevel > user.level) {
      addMessage(`🎉 LEVEL UP! You reached Level ${newLevel}! Keep it up!`, 'bot');
    }
    
    updateUserData({ ...user, points: newPoints, level: newLevel });
    addMessage(`+${amount} points for ${reason}!`, 'bot');
  };

  const checkStreak = (userData: UserData) => {
    const today = new Date().toISOString().split('T')[0];
    const lastLog = userData.lastLogDate;
    
    if (!lastLog) {
      return { ...userData, streak: 1, lastLogDate: today };
    }

    const lastDate = new Date(lastLog);
    const todayDate = new Date(today);
    const diffTime = Math.abs(todayDate.getTime() - lastDate.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 1) {
      // Consecutive day
      const newStreak = userData.streak + 1;
      if (newStreak % 7 === 0) {
        addMessage(`🔥 7-DAY STREAK! You're on fire!`, 'bot');
      }
      return { ...userData, streak: newStreak, lastLogDate: today };
    } else if (diffDays > 1) {
      // Streak broken
      addMessage(`💔 Streak broken. Let's start a new one today!`, 'bot');
      return { ...userData, streak: 1, lastLogDate: today };
    }
    
    return userData;
  };

  const startFast = () => {
    const startTime = Date.now();
    updateUserData({ ...user, isFasting: true, fastingStart: startTime });
    addMessage("Fasting started! Stay hydrated. 💧", 'bot');
  };

  const endFast = async () => {
    if (!user.fastingStart) return;
    
    const endTime = Date.now();
    const durationMs = endTime - user.fastingStart;
    const durationMin = Math.floor(durationMs / (1000 * 60));
    const durationHrs = (durationMin / 60).toFixed(1);

    const log: FastingLog = {
      id: Math.random().toString(36).substr(2, 9),
      startTime: user.fastingStart,
      endTime,
      duration: durationMin
    };

    if (firebaseUser) {
      const logDocRef = doc(db, 'users', firebaseUser.uid, 'fastingLogs', log.id);
      await setDoc(logDocRef, log).catch(e => handleFirestoreError(e, OperationType.WRITE, `users/${firebaseUser.uid}/fastingLogs/${log.id}`));
    } else {
      const newFastingLogs = [log, ...fastingLogs];
      setFastingLogs(newFastingLogs);
      localStorage.setItem('indiFuel_fasting_logs', JSON.stringify(newFastingLogs));
    }

    // Award points based on duration (10 points per hour)
    const pointsAwarded = Math.floor(durationMin / 60) * 10;
    awardPoints(pointsAwarded, `completing a ${durationHrs}h fast`);

    updateUserData({ ...user, isFasting: false, fastingStart: null });
    addMessage(`Fast ended! You fasted for ${durationHrs} hours. Great job!`, 'bot');
  };

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (user.isFasting && user.fastingStart) {
      interval = setInterval(() => {
        setFastingTime(Math.floor((Date.now() - (user.fastingStart || 0)) / 1000));
      }, 1000);
    } else {
      setFastingTime(0);
    }
    return () => clearInterval(interval);
  }, [user.isFasting, user.fastingStart]);

  const formatFastingTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };
  const ai = React.useMemo(() => new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! }), []);

  // Initialize Chat Session
  useEffect(() => {
    if (!ai) return;

    const logFoodTool = {
      name: "log_food",
      description: "Log one or more food items to the user's daily diary.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING, description: "Name of the food item" },
                quantity: { type: Type.NUMBER, description: "Quantity of the item" },
                kcal: { type: Type.NUMBER, description: "Calories per unit" },
                protein: { type: Type.NUMBER, description: "Protein in grams per unit" },
                carbs: { type: Type.NUMBER, description: "Carbs in grams per unit" },
                fat: { type: Type.NUMBER, description: "Fat in grams per unit" }
              },
              required: ["name", "quantity", "kcal", "protein", "carbs", "fat"]
            }
          }
        },
        required: ["items"]
      }
    };

    const logWaterTool = {
      name: "log_water",
      description: "Log water intake in ml.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          amount: { type: Type.NUMBER, description: "Amount of water in ml" }
        },
        required: ["amount"]
      }
    };

    chatSessionRef.current = ai.chats.create({
      model: "gemini-3-flash-preview",
      config: {
        systemInstruction: `You are IndiFuel Pro, a Senior AI Developer and Indian Nutritionist. 
        Your goal is to help users log their food, water intake, and provide nutritional advice. 
        When a user mentions food, use the 'log_food' tool to record it. 
        When a user mentions drinking water, use the 'log_water' tool.
        Be encouraging and provide brief insights about their choices (e.g., 'Great source of protein!'). 
        Reference this food library for accurate data when possible: ${JSON.stringify(FOOD_LIBRARY)}.
        If an item is not in the library, you MUST use the 'googleSearch' tool to find accurate nutritional information (calories, protein, carbs, fat) for that specific food item. 
        Once you have the data from the search, call 'log_food' with the retrieved values.
        Always respond in a friendly, professional tone.`,
        tools: [{ googleSearch: {} }, { functionDeclarations: [logFoodTool, logWaterTool] }],
        toolConfig: { includeServerSideToolInvocations: true }
      }
    });
  }, [ai]);

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Load Data from Firestore
  useEffect(() => {
    if (!isAuthReady || !firebaseUser) {
      // If not logged in, we can still use localStorage for guest mode
      const savedUser = localStorage.getItem('indiFuel_user');
      const savedLogs = localStorage.getItem('indiFuel_logs');
      const savedWaterLogs = localStorage.getItem('indiFuel_water_logs');
      
      if (savedUser) {
        const userData = JSON.parse(savedUser) as UserData;
        const updatedUser = checkStreak(userData);
        if (updatedUser.streak !== userData.streak) {
          setUser(updatedUser);
          localStorage.setItem('indiFuel_user', JSON.stringify(updatedUser));
        } else {
          setUser(userData);
        }
      }
      if (savedLogs) setLogs(JSON.parse(savedLogs));
      if (savedWaterLogs) setWaterLogs(JSON.parse(savedWaterLogs));
      const savedFasting = localStorage.getItem('indiFuel_fasting_logs');
      if (savedFasting) setFastingLogs(JSON.parse(savedFasting));
      return;
    }

    const userId = firebaseUser.uid;

    // Test connection
    const testConnection = async () => {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if(error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration. ");
        }
      }
    };
    testConnection();

    // User Data
    const userDocRef = doc(db, 'users', userId);
    const unsubscribeUser = onSnapshot(userDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const userData = docSnap.data() as UserData;
        const updatedUser = checkStreak(userData);
        if (updatedUser.streak !== userData.streak) {
          updateUserData(updatedUser);
        } else {
          setUser(updatedUser);
        }
        setShowSetup(false);
      } else {
        // Check if we have localStorage data to migrate
        const savedUser = localStorage.getItem('indiFuel_user');
        if (savedUser) {
          const parsedUser = JSON.parse(savedUser);
          setDoc(userDocRef, parsedUser).catch(e => handleFirestoreError(e, OperationType.WRITE, `users/${userId}`));
        } else {
          setShowSetup(true);
        }
      }
    }, (error) => handleFirestoreError(error, OperationType.GET, `users/${userId}`));

    // Logs
    const logsColRef = collection(db, 'users', userId, 'logs');
    const qLogs = query(logsColRef, orderBy('timestamp', 'desc'));
    const unsubscribeLogs = onSnapshot(qLogs, (snapshot) => {
      const newLogs = snapshot.docs.map(doc => doc.data() as LogEntry);
      setLogs(newLogs);

      // Migrate localStorage logs if Firestore is empty
      if (newLogs.length === 0) {
        const savedLogs = localStorage.getItem('indiFuel_logs');
        if (savedLogs) {
          const parsedLogs = JSON.parse(savedLogs) as LogEntry[];
          const batch = writeBatch(db);
          parsedLogs.forEach(log => {
            const logDocRef = doc(logsColRef, log.id);
            batch.set(logDocRef, log);
          });
          batch.commit().catch(e => handleFirestoreError(e, OperationType.WRITE, `users/${userId}/logs`));
        }
      }
    }, (error) => handleFirestoreError(error, OperationType.GET, `users/${userId}/logs`));

    // Water Logs
    const waterColRef = collection(db, 'users', userId, 'waterLogs');
    const qWater = query(waterColRef, orderBy('timestamp', 'desc'));
    const unsubscribeWater = onSnapshot(qWater, (snapshot) => {
      const newWater = snapshot.docs.map(doc => doc.data() as WaterLog);
      setWaterLogs(newWater);

      // Migrate localStorage water logs if Firestore is empty
      if (newWater.length === 0) {
        const savedWater = localStorage.getItem('indiFuel_water_logs');
        if (savedWater) {
          const parsedWater = JSON.parse(savedWater) as WaterLog[];
          const batch = writeBatch(db);
          parsedWater.forEach(log => {
            const logDocRef = doc(waterColRef, log.id);
            batch.set(logDocRef, log);
          });
          batch.commit().catch(e => handleFirestoreError(e, OperationType.WRITE, `users/${userId}/waterLogs`));
        }
      }
    }, (error) => handleFirestoreError(error, OperationType.GET, `users/${userId}/waterLogs`));

    // Fasting Logs
    const fastingColRef = collection(db, 'users', userId, 'fastingLogs');
    const qFasting = query(fastingColRef, orderBy('startTime', 'desc'));
    const unsubscribeFasting = onSnapshot(qFasting, (snapshot) => {
      const newFasting = snapshot.docs.map(doc => doc.data() as FastingLog);
      setFastingLogs(newFasting);
    }, (error) => handleFirestoreError(error, OperationType.GET, `users/${userId}/fastingLogs`));

    return () => {
      unsubscribeUser();
      unsubscribeLogs();
      unsubscribeWater();
      unsubscribeFasting();
    };
  }, [isAuthReady, firebaseUser]);

  // Save Data to Firestore (for updates from UI)
  const updateUserData = async (newData: UserData) => {
    setUser(newData);
    if (firebaseUser) {
      const userDocRef = doc(db, 'users', firebaseUser.uid);
      await setDoc(userDocRef, newData).catch(e => handleFirestoreError(e, OperationType.WRITE, `users/${firebaseUser.uid}`));
    } else {
      localStorage.setItem('indiFuel_user', JSON.stringify(newData));
    }
  };

  const addLogToDb = async (log: LogEntry) => {
    awardPoints(10, "logging food");
    const updatedUser = checkStreak(user);
    if (updatedUser.streak !== user.streak || updatedUser.lastLogDate !== user.lastLogDate) {
      updateUserData(updatedUser);
    }
    
    if (firebaseUser) {
      const logDocRef = doc(db, 'users', firebaseUser.uid, 'logs', log.id);
      await setDoc(logDocRef, log).catch(e => handleFirestoreError(e, OperationType.WRITE, `users/${firebaseUser.uid}/logs/${log.id}`));
    } else {
      setLogs(prev => {
        const newLogs = [log, ...prev];
        localStorage.setItem('indiFuel_logs', JSON.stringify(newLogs));
        return newLogs;
      });
    }
  };

  const addWaterToDb = async (log: WaterLog) => {
    awardPoints(5, "drinking water");
    if (firebaseUser) {
      const logDocRef = doc(db, 'users', firebaseUser.uid, 'waterLogs', log.id);
      await setDoc(logDocRef, log).catch(e => handleFirestoreError(e, OperationType.WRITE, `users/${firebaseUser.uid}/waterLogs/${log.id}`));
    } else {
      setWaterLogs(prev => {
        const newWater = [log, ...prev];
        localStorage.setItem('indiFuel_water_logs', JSON.stringify(newWater));
        return newWater;
      });
    }
  };

  const removeWaterFromDb = async (amount: number) => {
    const today = new Date().setHours(0, 0, 0, 0);
    const todayLogs = waterLogs.filter(log => new Date(log.timestamp).setHours(0, 0, 0, 0) === today);
    
    let remainingToRemove = amount;
    const batch = firebaseUser ? writeBatch(db) : null;
    const newWaterLogs = [...waterLogs];

    for (let i = todayLogs.length - 1; i >= 0; i--) {
      const log = todayLogs[i];
      if (remainingToRemove <= 0) break;

      if (remainingToRemove >= log.amount) {
        remainingToRemove -= log.amount;
        if (firebaseUser) {
          batch?.delete(doc(db, 'users', firebaseUser.uid, 'waterLogs', log.id));
        } else {
          const idx = newWaterLogs.findIndex(l => l.id === log.id);
          if (idx !== -1) newWaterLogs.splice(idx, 1);
        }
      } else {
        const newAmount = log.amount - remainingToRemove;
        remainingToRemove = 0;
        if (firebaseUser) {
          batch?.update(doc(db, 'users', firebaseUser.uid, 'waterLogs', log.id), { amount: newAmount });
        } else {
          const idx = newWaterLogs.findIndex(l => l.id === log.id);
          if (idx !== -1) newWaterLogs[idx].amount = newAmount;
        }
      }
    }

    if (firebaseUser && batch) {
      await batch.commit().catch(e => handleFirestoreError(e, OperationType.WRITE, `users/${firebaseUser.uid}/waterLogs`));
    } else {
      setWaterLogs(newWaterLogs);
      localStorage.setItem('indiFuel_water_logs', JSON.stringify(newWaterLogs));
    }
  };

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("Sign in error:", error);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      // Clear local state
      setUser(DEFAULT_USER);
      setLogs([]);
      setWaterLogs([]);
      setShowSetup(true);
    } catch (error) {
      console.error("Sign out error:", error);
    }
  };

  // Scroll to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const addMessage = (text: string, type: 'user' | 'bot') => {
    setMessages(prev => [...prev, {
      id: Math.random().toString(36).substr(2, 9),
      type,
      text,
      timestamp: Date.now()
    }]);
  };

  const handleLogging = async (text: string) => {
    if (!chatSessionRef.current) return;
    
    addMessage(text, 'user');
    setIsProcessing(true);
    
    try {
      const result = await chatSessionRef.current.sendMessage({ message: text });
      const response = result as GenerateContentResponse;
      
      // Check for tool calls
      const functionCalls = response.functionCalls;
      if (functionCalls) {
        for (const call of functionCalls) {
          if (call.name === 'log_food') {
            const items = (call.args as any).items;
            const itemsToLog = items.map((p: any) => ({
              name: p.name,
              quantity: p.quantity,
              item: {
                kcal: p.kcal,
                protein: p.protein,
                carbs: p.carbs,
                fat: p.fat,
                unit: "unit"
              }
            }));
            
            // We don't call logItems here because we want Gemini to provide the confirmation message
            // But we need to update the state
            updateLogsState(itemsToLog);
          } else if (call.name === 'log_water') {
            const amount = (call.args as any).amount;
            addWater(amount);
          }
        }
      }

      if (response.text) {
        addMessage(response.text, 'bot');
      } else if (functionCalls) {
        addMessage("Logged those items for you! Anything else?", 'bot');
      }

    } catch (error) {
      console.error("Gemini Error:", error);
      addMessage("Sorry, I had trouble processing that. Please try again or use the search bar.", 'bot');
    } finally {
      setIsProcessing(false);
    }
  };

  const updateLogsState = async (items: { name: string; quantity: number; item: FoodItem }[]) => {
    if (firebaseUser) {
      const batch = writeBatch(db);
      const logsColRef = collection(db, 'users', firebaseUser.uid, 'logs');
      
      items.forEach(p => {
        const id = Math.random().toString(36).substr(2, 9);
        const log: LogEntry = {
          id,
          timestamp: Date.now(),
          name: p.name,
          kcal: p.item.kcal * p.quantity,
          protein: p.item.protein * p.quantity,
          carbs: p.item.carbs * p.quantity,
          fat: p.item.fat * p.quantity,
          quantity: p.quantity
        };
        batch.set(doc(logsColRef, id), log);
      });
      
      await batch.commit().catch(e => handleFirestoreError(e, OperationType.WRITE, `users/${firebaseUser.uid}/logs`));
    } else {
      setLogs(prev => {
        const newEntries = items.map(p => ({
          id: Math.random().toString(36).substr(2, 9),
          timestamp: Date.now(),
          name: p.name,
          kcal: p.item.kcal * p.quantity,
          protein: p.item.protein * p.quantity,
          carbs: p.item.carbs * p.quantity,
          fat: p.item.fat * p.quantity,
          quantity: p.quantity
        }));
        const newLogs = [...newEntries, ...prev];
        localStorage.setItem('indiFuel_logs', JSON.stringify(newLogs));
        return newLogs;
      });
    }
  };

  const logItems = (items: { name: string; quantity: number; item: FoodItem }[]) => {
    let totalKcal = 0;
    let totalProtein = 0;
    let totalCarbs = 0;
    let totalFat = 0;

    items.forEach(p => {
      const kcal = p.item.kcal * p.quantity;
      const protein = p.item.protein * p.quantity;
      const carbs = p.item.carbs * p.quantity;
      const fat = p.item.fat * p.quantity;
      
      totalKcal += kcal;
      totalProtein += protein;
      totalCarbs += carbs;
      totalFat += fat;

      const log: LogEntry = {
        id: Math.random().toString(36).substr(2, 9),
        timestamp: Date.now(),
        name: p.name,
        kcal,
        protein,
        carbs,
        fat,
        quantity: p.quantity
      };
      addLogToDb(log);
    });

    const summary = items.map(p => `${p.quantity} ${p.name}`).join(' and ');
    addMessage(`Logged ${summary}. Total: ${Math.round(totalKcal)} kcal | ${Math.round(totalProtein)}g Protein.`, 'bot');
    setIsSearching(false);
    setSearchTerm('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isProcessing) return;

    handleLogging(inputValue);
    setInputValue('');
  };

  const resetDay = async () => {
    const today = new Date().setHours(0, 0, 0, 0);
    const todayLogs = logs.filter(log => new Date(log.timestamp).setHours(0, 0, 0, 0) === today);
    const todayWater = waterLogs.filter(log => new Date(log.timestamp).setHours(0, 0, 0, 0) === today);

    if (firebaseUser) {
      const batch = writeBatch(db);
      todayLogs.forEach(log => {
        batch.delete(doc(db, 'users', firebaseUser.uid, 'logs', log.id));
      });
      todayWater.forEach(log => {
        batch.delete(doc(db, 'users', firebaseUser.uid, 'waterLogs', log.id));
      });
      await batch.commit().catch(e => handleFirestoreError(e, OperationType.DELETE, `users/${firebaseUser.uid}`));
    } else {
      const newLogs = logs.filter(log => new Date(log.timestamp).setHours(0, 0, 0, 0) !== today);
      const newWater = waterLogs.filter(log => new Date(log.timestamp).setHours(0, 0, 0, 0) !== today);
      setLogs(newLogs);
      setWaterLogs(newWater);
      localStorage.setItem('indiFuel_logs', JSON.stringify(newLogs));
      localStorage.setItem('indiFuel_water_logs', JSON.stringify(newWater));
    }

    addMessage("Today's logs have been cleared.", 'bot');
    setView('chat');
  };

  const clearDatabase = async () => {
    if (firebaseUser) {
      const batch = writeBatch(db);
      logs.forEach(log => {
        batch.delete(doc(db, 'users', firebaseUser.uid, 'logs', log.id));
      });
      waterLogs.forEach(log => {
        batch.delete(doc(db, 'users', firebaseUser.uid, 'waterLogs', log.id));
      });
      batch.delete(doc(db, 'users', firebaseUser.uid));
      await batch.commit().catch(e => handleFirestoreError(e, OperationType.DELETE, `users/${firebaseUser.uid}`));
    }
    localStorage.clear();
    window.location.reload();
  };

  const syncHistoryToFile = async () => {
    if (logs.length === 0) {
      addMessage("No logs to sync.", 'bot');
      return;
    }

    // Format data
    let output = "INDI-FUEL PRO NUTRITION HISTORY\n";
    output += "================================\n";
    output += `Generated on: ${new Date().toLocaleString()}\n\n`;

    // Aggregation helpers
    const getWeekNumber = (d: Date) => {
      const date = new Date(d.getTime());
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() + 3 - (date.getDay() + 6) % 7);
      const week1 = new Date(date.getFullYear(), 0, 4);
      return 1 + Math.round(((date.getTime() - week1.getTime()) / 86400000 - 3 + (week1.getDay() + 6) % 7) / 7);
    };

    const dailyTotals: Record<string, { kcal: number, water: number, date: Date, logs: LogEntry[] }> = {};
    logs.forEach(log => {
      const dateKey = new Date(log.timestamp).toLocaleDateString();
      if (!dailyTotals[dateKey]) dailyTotals[dateKey] = { kcal: 0, water: 0, date: new Date(log.timestamp), logs: [] };
      dailyTotals[dateKey].kcal += log.kcal;
      dailyTotals[dateKey].logs.push(log);
    });

    waterLogs.forEach(log => {
      const dateKey = new Date(log.timestamp).toLocaleDateString();
      if (!dailyTotals[dateKey]) dailyTotals[dateKey] = { kcal: 0, water: 0, date: new Date(log.timestamp), logs: [] };
      dailyTotals[dateKey].water += log.amount;
    });

    const weekly: Record<string, { kcal: number, water: number, deficit: number, count: number }> = {};
    const monthly: Record<string, { kcal: number, water: number, deficit: number, count: number }> = {};
    const yearly: Record<string, { kcal: number, water: number, deficit: number, count: number }> = {};

    output += "DAILY LOGS\n";
    output += "----------\n";
    Object.entries(dailyTotals).sort((a, b) => b[1].date.getTime() - a[1].date.getTime()).forEach(([date, data]) => {
      const deficit = user.tdee - data.kcal;
      output += `Date: ${date}\n`;
      output += `Total Calories: ${Math.round(data.kcal)} kcal\n`;
      output += `Daily Deficit: ${Math.round(deficit)} kcal\n`;
      output += `Water Intake: ${(data.water / 1000).toFixed(1)}L\n`;
      output += `Items: ${data.logs.map(l => `${l.quantity}x ${l.name} (${Math.round(l.kcal)} kcal)`).join(', ')}\n`;
      output += "----------------\n";

      const weekKey = `${data.date.getFullYear()}-W${getWeekNumber(data.date)}`;
      const monthKey = `${data.date.getFullYear()}-${data.date.getMonth() + 1}`;
      const yearKey = `${data.date.getFullYear()}`;

      if (!weekly[weekKey]) weekly[weekKey] = { kcal: 0, water: 0, deficit: 0, count: 0 };
      weekly[weekKey].kcal += data.kcal;
      weekly[weekKey].water += data.water;
      weekly[weekKey].deficit += deficit;
      weekly[weekKey].count++;

      if (!monthly[monthKey]) monthly[monthKey] = { kcal: 0, water: 0, deficit: 0, count: 0 };
      monthly[monthKey].kcal += data.kcal;
      monthly[monthKey].water += data.water;
      monthly[monthKey].deficit += deficit;
      monthly[monthKey].count++;

      if (!yearly[yearKey]) yearly[yearKey] = { kcal: 0, water: 0, deficit: 0, count: 0 };
      yearly[yearKey].kcal += data.kcal;
      yearly[yearKey].water += data.water;
      yearly[yearKey].deficit += deficit;
      yearly[yearKey].count++;
    });

    output += "\nWEEKLY SUMMARY\n";
    output += "--------------\n";
    Object.entries(weekly).forEach(([week, data]) => {
      output += `Week: ${week}\n`;
      output += `Avg Calories: ${Math.round(data.kcal / data.count)} kcal/day\n`;
      output += `Avg Water: ${(data.water / data.count / 1000).toFixed(1)}L/day\n`;
      output += `Total Deficit: ${Math.round(data.deficit)} kcal\n`;
      output += "----------------\n";
    });

    output += "\nMONTHLY SUMMARY\n";
    output += "---------------\n";
    Object.entries(monthly).forEach(([month, data]) => {
      output += `Month: ${month}\n`;
      output += `Avg Calories: ${Math.round(data.kcal / data.count)} kcal/day\n`;
      output += `Avg Water: ${(data.water / data.count / 1000).toFixed(1)}L/day\n`;
      output += `Total Deficit: ${Math.round(data.deficit)} kcal\n`;
      output += "----------------\n";
    });

    output += "\nYEARLY SUMMARY\n";
    output += "--------------\n";
    Object.entries(yearly).forEach(([year, data]) => {
      output += `Year: ${year}\n`;
      output += `Avg Calories: ${Math.round(data.kcal / data.count)} kcal/day\n`;
      output += `Avg Water: ${(data.water / data.count / 1000).toFixed(1)}L/day\n`;
      output += `Total Deficit: ${Math.round(data.deficit)} kcal\n`;
      output += "----------------\n";
    });

    try {
      setIsProcessing(true);
      const response = await fetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: output })
      });
      const result = await response.json();
      if (result.status === 'ok') {
        addMessage("History synced to history/nutrition_history.txt successfully!", 'bot');
      }
    } catch (error) {
      console.error("Sync error:", error);
      addMessage("Failed to sync history to file.", 'bot');
    } finally {
      setIsProcessing(false);
    }
  };

  // --- Analytics Data ---

  const getTodayStats = () => {
    const today = new Date().setHours(0, 0, 0, 0);
    const todayLogs = logs.filter(log => new Date(log.timestamp).setHours(0, 0, 0, 0) === today);
    const todayWater = waterLogs.filter(log => new Date(log.timestamp).setHours(0, 0, 0, 0) === today)
                                .reduce((sum, log) => sum + log.amount, 0);
    
    return {
      kcal: todayLogs.reduce((acc, curr) => acc + curr.kcal, 0),
      protein: todayLogs.reduce((acc, curr) => acc + curr.protein, 0),
      carbs: todayLogs.reduce((acc, curr) => acc + curr.carbs, 0),
      fat: todayLogs.reduce((acc, curr) => acc + curr.fat, 0),
      water: todayWater
    };
  };

  const addWater = (amount: number) => {
    const log: WaterLog = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: Date.now(),
      amount
    };
    addWaterToDb(log);
  };

  const removeWater = (amount: number) => {
    removeWaterFromDb(amount);
  };

  const todayStats = getTodayStats();
  const liveDeficit = user ? user.tdee - todayStats.kcal : 0;

  const getChartData = () => {
    const last7Days = [...Array(7)].map((_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - i);
      return d.setHours(0, 0, 0, 0);
    }).reverse();

    const dailyKcal = last7Days.map(day => {
      return logs
        .filter(log => new Date(log.timestamp).setHours(0, 0, 0, 0) === day)
        .reduce((sum, log) => sum + log.kcal, 0);
    });

    return {
      labels: last7Days.map(day => new Date(day).toLocaleDateString('en-IN', { weekday: 'short' })),
      datasets: [
        {
          label: 'Calories Consumed',
          data: dailyKcal,
          borderColor: '#f97316',
          backgroundColor: 'rgba(249, 115, 22, 0.2)',
          tension: 0.4,
          fill: true,
        },
        {
          label: 'Target (TDEE)',
          data: Array(7).fill(user?.tdee || 2000),
          borderColor: '#10b981',
          borderDash: [5, 5],
          pointRadius: 0,
        }
      ]
    };
  };

  const getMacroData = () => {
    return {
      labels: ['Protein (g)', 'Carbs (g)', 'Fat (g)'],
      datasets: [
        {
          data: [todayStats.protein, todayStats.carbs, todayStats.fat],
          backgroundColor: ['#3b82f6', '#f59e0b', '#ef4444'],
          borderWidth: 0,
        }
      ]
    };
  };

  const getDailyMacroTrendData = () => {
    const last7Days = [...Array(7)].map((_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - i);
      return d.setHours(0, 0, 0, 0);
    }).reverse();

    const protein = last7Days.map(day => 
      logs.filter(log => new Date(log.timestamp).setHours(0, 0, 0, 0) === day)
          .reduce((sum, log) => sum + log.protein, 0)
    );
    const carbs = last7Days.map(day => 
      logs.filter(log => new Date(log.timestamp).setHours(0, 0, 0, 0) === day)
          .reduce((sum, log) => sum + log.carbs, 0)
    );
    const fat = last7Days.map(day => 
      logs.filter(log => new Date(log.timestamp).setHours(0, 0, 0, 0) === day)
          .reduce((sum, log) => sum + log.fat, 0)
    );

    return {
      labels: last7Days.map(day => new Date(day).toLocaleDateString('en-IN', { weekday: 'short' })),
      datasets: [
        { label: 'Protein', data: protein, backgroundColor: '#3b82f6' },
        { label: 'Carbs', data: carbs, backgroundColor: '#f59e0b' },
        { label: 'Fat', data: fat, backgroundColor: '#ef4444' }
      ]
    };
  };

  const getWeeklyMacroTrendData = () => {
    const weeklyMacros: Record<string, { protein: number, carbs: number, fat: number }> = {};
    
    const getWeekNumber = (d: Date) => {
      const date = new Date(d.getTime());
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() + 3 - (date.getDay() + 6) % 7);
      const week1 = new Date(date.getFullYear(), 0, 4);
      return 1 + Math.round(((date.getTime() - week1.getTime()) / 86400000 - 3 + (week1.getDay() + 6) % 7) / 7);
    };

    logs.forEach(log => {
      const d = new Date(log.timestamp);
      const weekKey = `W${getWeekNumber(d)}`;
      if (!weeklyMacros[weekKey]) weeklyMacros[weekKey] = { protein: 0, carbs: 0, fat: 0 };
      weeklyMacros[weekKey].protein += log.protein;
      weeklyMacros[weekKey].carbs += log.carbs;
      weeklyMacros[weekKey].fat += log.fat;
    });

    const labels = Object.keys(weeklyMacros).sort();
    return {
      labels,
      datasets: [
        { label: 'Protein', data: labels.map(l => weeklyMacros[l].protein), backgroundColor: '#3b82f6' },
        { label: 'Carbs', data: labels.map(l => weeklyMacros[l].carbs), backgroundColor: '#f59e0b' },
        { label: 'Fat', data: labels.map(l => weeklyMacros[l].fat), backgroundColor: '#ef4444' }
      ]
    };
  };

  const toggleSelectItem = (name: string, item: FoodItem) => {
    setSelectedItems(prev => {
      const newSelected = { ...prev };
      if (newSelected[name]) {
        delete newSelected[name];
      } else {
        newSelected[name] = { item, quantity: 1 };
      }
      return newSelected;
    });
  };

  const updateSelectedQuantity = (name: string, quantity: number) => {
    setSelectedItems(prev => {
      if (!prev[name]) return prev;
      return {
        ...prev,
        [name]: { ...prev[name], quantity: Math.max(1, quantity) }
      };
    });
  };

  const logSelectedItems = () => {
    const itemsToLog = Object.entries(selectedItems).map(([name, data]) => ({
      name: name.charAt(0).toUpperCase() + name.slice(1),
      quantity: (data as { quantity: number }).quantity,
      item: (data as { item: FoodItem }).item
    }));
    
    if (itemsToLog.length > 0) {
      updateLogsState(itemsToLog);
      const summary = itemsToLog.map(p => `${p.quantity} ${p.name}`).join(' and ');
      addMessage(`Manually logged ${summary}.`, 'bot');
      setSelectedItems({});
      setIsSearching(false);
      setSearchTerm('');
    }
  };

  const filteredFood = Object.entries(FOOD_LIBRARY).filter(([name]) => 
    name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const topSuggestion = searchTerm && filteredFood.length > 0 && filteredFood[0][0].toLowerCase().startsWith(searchTerm.toLowerCase()) 
    ? filteredFood[0][0] 
    : '';

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isSearching) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSuggestionIndex(prev => Math.min(prev + 1, filteredFood.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSuggestionIndex(prev => Math.max(prev - 1, -1));
    } else if (e.key === 'Enter' && suggestionIndex >= 0) {
      e.preventDefault();
      const [name, item] = filteredFood[suggestionIndex];
      toggleSelectItem(name, item);
    } else if (e.key === 'Tab' && topSuggestion && suggestionIndex === -1) {
      e.preventDefault();
      setSearchTerm(topSuggestion);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-slate-50 font-sans text-slate-900 max-w-md mx-auto shadow-2xl overflow-hidden relative">
      <AnimatePresence>
        {confirmModal.show && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="bg-white rounded-3xl p-6 w-full max-w-xs shadow-2xl"
            >
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-4 ${confirmModal.type === 'danger' ? 'bg-rose-100 text-rose-600' : 'bg-amber-100 text-amber-600'}`}>
                <Info size={24} />
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-2">{confirmModal.title}</h3>
              <p className="text-sm text-slate-600 mb-6">{confirmModal.message}</p>
              <div className="flex gap-3">
                <button
                  onClick={() => setConfirmModal(prev => ({ ...prev, show: false }))}
                  className="flex-1 py-3 rounded-xl font-bold text-slate-500 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    confirmModal.onConfirm();
                    setConfirmModal(prev => ({ ...prev, show: false }));
                  }}
                  className={`flex-1 py-3 rounded-xl font-bold text-white shadow-lg transition-all active:scale-95 ${confirmModal.type === 'danger' ? 'bg-rose-500 shadow-rose-200' : 'bg-orange-500 shadow-orange-200'}`}
                >
                  Confirm
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showSetup && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-white flex flex-col items-center justify-center p-6 overflow-y-auto"
          >
            <div className="max-w-md w-full space-y-8">
              <div className="text-center">
                <div className="w-20 h-20 bg-orange-500 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-xl shadow-orange-200">
                  <Flame size={40} className="text-white" />
                </div>
                <h1 className="text-3xl font-black text-slate-900 mb-2">Welcome to IndiFuel Pro</h1>
                <p className="text-slate-500">Let's set up your profile for accurate nutrition tracking.</p>
              </div>

              <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100 space-y-4">
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">What should we call you?</label>
                    <input 
                      type="text" 
                      placeholder="Enter your name"
                      value={user.name}
                      onChange={(e) => setUser({ ...user, name: e.target.value })}
                      className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-500 mb-1">Age</label>
                      <input 
                        type="number" 
                        value={user.age}
                        onChange={(e) => {
                          const age = parseInt(e.target.value) || 0;
                          const tdee = calculateTDEE(user.weight, user.height, age, user.gender, user.activityLevel);
                          setUser({ ...user, age, tdee });
                        }}
                        className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 mb-1">Gender</label>
                      <select 
                        value={user.gender}
                        onChange={(e) => {
                          const gender = e.target.value as 'male' | 'female';
                          const tdee = calculateTDEE(user.weight, user.height, user.age, gender, user.activityLevel);
                          setUser({ ...user, gender, tdee });
                        }}
                        className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-orange-500"
                      >
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">Activity Level</label>
                    <select 
                      value={user.activityLevel}
                      onChange={(e) => {
                        const activityLevel = e.target.value as UserData['activityLevel'];
                        const tdee = calculateTDEE(user.weight, user.height, user.age, user.gender, activityLevel);
                        setUser({ ...user, activityLevel, tdee });
                      }}
                      className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-orange-500"
                    >
                      <option value="sedentary">Sedentary (Office job, little exercise)</option>
                      <option value="light">Lightly Active (1-3 days/week exercise)</option>
                      <option value="moderate">Moderately Active (3-5 days/week exercise)</option>
                      <option value="active">Very Active (6-7 days/week exercise)</option>
                      <option value="extra">Extra Active (Physical job + hard exercise)</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-500 mb-1">Height (cm)</label>
                      <input 
                        type="number" 
                        value={user.height}
                        onChange={(e) => {
                          const height = parseInt(e.target.value) || 0;
                          const tdee = calculateTDEE(user.weight, height, user.age, user.gender, user.activityLevel);
                          setUser({ ...user, height, tdee });
                        }}
                        className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 mb-1">Weight (kg)</label>
                      <input 
                        type="number" 
                        value={user.weight}
                        onChange={(e) => {
                          const weight = parseInt(e.target.value) || 0;
                          const tdee = calculateTDEE(weight, user.height, user.age, user.gender, user.activityLevel);
                          setUser({ ...user, weight, tdee });
                        }}
                        className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-200">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-medium text-slate-600">Your Daily Target</span>
                      <span className="text-xl font-bold text-orange-600">{user.tdee} kcal</span>
                    </div>
                  </div>
                </div>
              </div>

              <button
                onClick={() => {
                  updateUserData(user);
                  setShowSetup(false);
                }}
                className="w-full bg-orange-500 text-white font-bold py-4 rounded-2xl shadow-xl shadow-orange-200 active:scale-95 transition-all flex items-center justify-center gap-2"
              >
                Start My Journey
                <ChevronLeft size={20} className="rotate-180" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      
      {/* Header */}
      <header className="bg-white border-b border-slate-200 p-4 flex items-center justify-between sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-orange-500 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-orange-200">
            <Flame size={24} fill="currentColor" />
          </div>
          <div>
            <h1 className="font-bold text-lg leading-tight">IndiFuel Pro</h1>
            {user && (
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider">
                <span className="text-orange-600 bg-orange-50 px-1.5 rounded">Lvl {user.level}</span>
                <span className="text-blue-600 bg-blue-50 px-1.5 rounded">{user.points} pts</span>
                <span className="text-rose-600 bg-rose-50 px-1.5 rounded flex items-center gap-0.5">
                  <Flame size={10} fill="currentColor" /> {user.streak}
                </span>
              </div>
            )}
          </div>
        </div>
        <div className="flex gap-1.5">
          <button 
            onClick={() => setView(view === 'fasting' ? 'chat' : 'fasting')}
            className={`p-2 rounded-xl transition-colors ${view === 'fasting' ? 'bg-indigo-100 text-indigo-600' : 'hover:bg-slate-100 text-slate-500'}`}
            title="Fasting"
          >
            <Clock size={20} />
          </button>
          <button 
            onClick={() => setView(view === 'dashboard' ? 'chat' : 'dashboard')}
            className={`p-2 rounded-xl transition-colors ${view === 'dashboard' ? 'bg-orange-100 text-orange-600' : 'hover:bg-slate-100 text-slate-500'}`}
            title="Analytics"
          >
            <BarChart2 size={20} />
          </button>
          <button 
            onClick={() => setView(view === 'settings' ? 'chat' : 'settings')}
            className={`p-2 rounded-xl transition-colors ${view === 'settings' ? 'bg-slate-200 text-slate-900' : 'hover:bg-slate-100 text-slate-500'}`}
            title="Settings"
          >
            <Settings size={20} />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 overflow-hidden relative flex flex-col">
        
        <AnimatePresence mode="wait">
          {view === 'chat' && (
            <motion.div 
              key="chat"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="flex-1 overflow-hidden flex flex-col"
            >
              {/* Search Bar */}
              {user && (
                <div className="p-4 bg-white border-b border-slate-100">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                    
                    {/* Ghost Suggestion */}
                    {topSuggestion && (
                      <div className="absolute left-10 top-1/2 -translate-y-1/2 text-sm text-slate-300 pointer-events-none select-none">
                        <span className="opacity-0">{searchTerm}</span>
                        {topSuggestion.slice(searchTerm.length)}
                      </div>
                    )}

                    <input
                      type="text"
                      placeholder="Search food library..."
                      value={searchTerm}
                      onChange={(e) => {
                        setSearchTerm(e.target.value);
                        setIsSearching(e.target.value.length > 0);
                        setSuggestionIndex(-1);
                      }}
                      onKeyDown={handleKeyDown}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-10 py-2 text-sm focus:ring-2 focus:ring-orange-500 outline-none transition-all relative z-10 bg-transparent"
                    />
                    {searchTerm && (
                      <button 
                        onClick={() => { setSearchTerm(''); setIsSearching(false); }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <X size={18} />
                      </button>
                    )}
                  </div>
                  
                  {/* Search Results */}
                  <AnimatePresence>
                    {isSearching && (
                      <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="absolute left-4 right-4 mt-2 bg-white rounded-2xl shadow-xl border border-slate-100 z-30 max-h-[70vh] flex flex-col"
                      >
                        <div className="overflow-y-auto flex-1">
                          {filteredFood.length > 0 ? (
                            filteredFood.map(([name, item], index) => (
                              <div
                                key={name}
                                onClick={() => toggleSelectItem(name, item)}
                                className={`w-full flex items-center justify-between p-4 border-b border-slate-50 last:border-0 transition-colors cursor-pointer ${
                                  suggestionIndex === index ? 'bg-orange-50' : 'hover:bg-slate-50'
                                }`}
                              >
                                <div className="flex items-center gap-3 flex-1">
                                  <input 
                                    type="checkbox" 
                                    checked={!!selectedItems[name]}
                                    onChange={(e) => {
                                      e.stopPropagation();
                                      toggleSelectItem(name, item);
                                    }}
                                    className="w-5 h-5 rounded border-slate-300 text-orange-500 focus:ring-orange-500"
                                  />
                                  <div className="text-left">
                                    <div className="font-bold text-slate-800 capitalize">
                                      {name.toLowerCase().startsWith(searchTerm.toLowerCase()) ? (
                                        <>
                                          <span className="text-orange-500">{name.slice(0, searchTerm.length)}</span>
                                          {name.slice(searchTerm.length)}
                                        </>
                                      ) : (
                                        name
                                      )}
                                    </div>
                                    <div className="text-xs text-slate-500">{item.kcal} kcal per {item.unit}</div>
                                  </div>
                                </div>
                                
                                {selectedItems[name] && (
                                  <div 
                                    className="flex items-center gap-2 bg-slate-100 rounded-lg p-1"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button 
                                      onClick={() => updateSelectedQuantity(name, selectedItems[name].quantity - 1)}
                                      className="w-6 h-6 flex items-center justify-center bg-white rounded shadow-sm text-slate-600"
                                    >
                                      -
                                    </button>
                                    <input 
                                      type="number" 
                                      value={selectedItems[name].quantity}
                                      onChange={(e) => updateSelectedQuantity(name, parseInt(e.target.value) || 1)}
                                      className="w-8 text-center bg-transparent text-sm font-bold outline-none"
                                    />
                                    <button 
                                      onClick={() => updateSelectedQuantity(name, selectedItems[name].quantity + 1)}
                                      className="w-6 h-6 flex items-center justify-center bg-white rounded shadow-sm text-slate-600"
                                    >
                                      +
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))
                          ) : (
                            <div className="p-8 text-center text-slate-400 text-sm">
                              No food found matching "{searchTerm}"
                            </div>
                          )}
                        </div>

                        {Object.keys(selectedItems).length > 0 && (
                          <div className="p-4 bg-slate-50 border-t border-slate-100 rounded-b-2xl">
                            <button 
                              onClick={logSelectedItems}
                              className="w-full bg-orange-500 text-white font-bold py-3 rounded-xl shadow-lg shadow-orange-200 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                            >
                              <Plus size={20} />
                              Log {Object.keys(selectedItems).length} Item(s)
                            </button>
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-4 space-y-4 scroll-smooth">
                {/* Water Tracker Quick Access */}
                <div className="bg-blue-50 border border-blue-100 rounded-3xl p-4 mb-2">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center text-white">
                        <Droplets size={16} />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-blue-600 uppercase tracking-wider">Water Intake</div>
                        <div className="text-sm font-black text-blue-900">{(todayStats.water / 1000).toFixed(1)}L / 3.0L</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={() => removeWater(250)}
                        className="w-8 h-8 flex items-center justify-center bg-white border border-blue-200 rounded-xl text-blue-600 hover:bg-blue-100 transition-colors"
                      >
                        -
                      </button>
                      <button 
                        onClick={() => addWater(250)}
                        className="w-8 h-8 flex items-center justify-center bg-blue-600 rounded-xl text-white shadow-lg shadow-blue-200 hover:bg-blue-700 transition-colors"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div className="w-full bg-blue-200 h-2 rounded-full overflow-hidden">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min((todayStats.water / 3000) * 100, 100)}%` }}
                      className="h-full bg-blue-600"
                    />
                  </div>
                </div>

                {messages.map((msg) => (
                  <div 
                    key={msg.id} 
                    className={`flex ${msg.type === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div className={`flex gap-2 max-w-[85%] ${msg.type === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                      <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center ${msg.type === 'user' ? 'bg-blue-500' : 'bg-orange-500'} text-white`}>
                        {msg.type === 'user' ? <User size={16} /> : <Bot size={16} />}
                      </div>
                      <div className={`p-3 rounded-2xl shadow-sm text-sm ${
                        msg.type === 'user' 
                          ? 'bg-blue-600 text-white rounded-tr-none' 
                          : 'bg-white border border-slate-100 text-slate-800 rounded-tl-none'
                      }`}>
                        {msg.text}
                        <div className={`text-[10px] mt-1 opacity-60 text-right`}>
                          {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>
            </motion.div>
          )}

          {view === 'dashboard' && (
            <motion.div 
              key="dashboard"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="flex-1 overflow-y-auto p-6 space-y-8 bg-white"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold">Analytics</h2>
                <button onClick={() => setView('chat')} className="text-orange-500 text-sm font-semibold">Back to Chat</button>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-orange-50 p-4 rounded-2xl border border-orange-100">
                  <div className="text-orange-600 mb-1"><Target size={18} /></div>
                  <div className="text-2xl font-bold">{user?.tdee || 0}</div>
                  <div className="text-xs text-orange-600 font-medium">Daily Target</div>
                </div>
                <div className="bg-blue-50 p-4 rounded-2xl border border-blue-100">
                  <div className="text-blue-600 mb-1"><Droplets size={18} /></div>
                  <div className="text-2xl font-bold">{(todayStats.water / 1000).toFixed(1)}L</div>
                  <div className="text-xs text-blue-600 font-medium">Water Intake</div>
                </div>
                <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-100">
                  <div className="text-emerald-600 mb-1"><Utensils size={18} /></div>
                  <div className="text-2xl font-bold">{Math.round(todayStats.kcal)}</div>
                  <div className="text-xs text-emerald-600 font-medium">Consumed Today</div>
                </div>
                <div className="bg-rose-50 p-4 rounded-2xl border border-rose-100">
                  <div className="text-rose-600 mb-1"><BarChart2 size={18} /></div>
                  <div className="text-2xl font-bold">{liveDeficit}</div>
                  <div className="text-xs text-rose-600 font-medium">Live Deficit</div>
                </div>
              </div>

              {/* Line Chart */}
              <div className="space-y-3">
                <h3 className="font-bold text-slate-700 flex items-center gap-2">
                  <BarChart2 size={18} className="text-orange-500" />
                  Calories vs Target
                </h3>
                <div className="h-64 w-full bg-slate-50 rounded-2xl p-4 border border-slate-100">
                  <Line 
                    data={getChartData()} 
                    options={{ 
                      responsive: true, 
                      maintainAspectRatio: false,
                      plugins: { legend: { display: false } },
                      scales: { y: { beginAtZero: true } }
                    }} 
                  />
                </div>
              </div>

              {/* Pie Chart */}
              <div className="space-y-3">
                <h3 className="font-bold text-slate-700 flex items-center gap-2">
                  <Info size={18} className="text-blue-500" />
                  Macro Split (Today)
                </h3>
                <div className="flex items-center gap-6 bg-slate-50 rounded-2xl p-6 border border-slate-100">
                  <div className="w-32 h-32">
                    <Pie 
                      data={getMacroData()} 
                      options={{ 
                        responsive: true, 
                        maintainAspectRatio: false,
                        plugins: { legend: { display: false } }
                      }} 
                    />
                  </div>
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-blue-500" /> Protein</span>
                      <span className="font-bold">{Math.round(todayStats.protein)}g</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-amber-500" /> Carbs</span>
                      <span className="font-bold">{Math.round(todayStats.carbs)}g</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-rose-500" /> Fat</span>
                      <span className="font-bold">{Math.round(todayStats.fat)}g</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Macro Trends Section */}
              <div className="space-y-6">
                <h3 className="font-bold text-slate-700 flex items-center gap-2">
                  <BarChart2 size={18} className="text-orange-500" />
                  Macro Trends
                </h3>
                
                <div className="space-y-8">
                  <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100">
                    <h4 className="text-sm font-bold text-slate-500 mb-4">Daily Macro Intake (Last 7 Days)</h4>
                    <div className="h-64">
                      <Bar 
                        data={getDailyMacroTrendData()}
                        options={{
                          responsive: true,
                          maintainAspectRatio: false,
                          scales: {
                            x: { stacked: true },
                            y: { stacked: true, beginAtZero: true }
                          },
                          plugins: {
                            legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 10 } } }
                          }
                        }}
                      />
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100">
                    <h4 className="text-sm font-bold text-slate-500 mb-4">Weekly Macro Totals</h4>
                    <div className="h-64">
                      <Bar 
                        data={getWeeklyMacroTrendData()}
                        options={{
                          responsive: true,
                          maintainAspectRatio: false,
                          scales: {
                            x: { stacked: true },
                            y: { stacked: true, beginAtZero: true }
                          },
                          plugins: {
                            legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 10 } } }
                          }
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Recent Logs Section */}
              <div className="space-y-4">
                <h3 className="font-bold text-slate-700 flex items-center gap-2">
                  <Clock size={18} className="text-slate-400" />
                  Recent Logs (Today)
                </h3>
                
                <div className="space-y-3">
                  {(() => {
                    const todayLogs = logs.filter(log => new Date(log.timestamp).setHours(0, 0, 0, 0) === new Date().setHours(0, 0, 0, 0));
                    return todayLogs.length > 0 ? (
                      todayLogs.map((log, index) => (
                        <div key={log.id} className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-100">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center shadow-sm text-orange-500">
                              <Utensils size={20} />
                            </div>
                            <div>
                              <div className="text-sm font-bold text-slate-800 capitalize">{log.name}</div>
                              <div className="text-xs text-slate-500">
                                {log.quantity} unit{log.quantity > 1 ? 's' : ''} • {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </div>
                              {index < todayLogs.length - 1 && (
                                <div className="text-[10px] text-blue-500 font-bold mt-1 flex items-center gap-1">
                                  <Clock size={10} />
                                  Digestive Gap: {Math.floor((todayLogs[index].timestamp - todayLogs[index + 1].timestamp) / (1000 * 60))} mins
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-sm font-black text-slate-800">{Math.round(log.kcal)} kcal</div>
                            <div className="text-[10px] text-slate-400">P: {Math.round(log.protein)}g • C: {Math.round(log.carbs)}g • F: {Math.round(log.fat)}g</div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-8 bg-slate-50 rounded-3xl border border-dashed border-slate-200">
                        <div className="text-slate-400 mb-2"><Utensils size={24} className="mx-auto opacity-50" /></div>
                        <p className="text-sm text-slate-500">No food logged today yet.</p>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </motion.div>
          )}

          {view === 'fasting' && (
            <motion.div 
              key="fasting"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="flex-1 overflow-y-auto p-6 space-y-8 bg-white"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold">Intermittent Fasting</h2>
                <button onClick={() => setView('chat')} className="text-orange-500 text-sm font-semibold">Back to Chat</button>
              </div>

              <div className="bg-indigo-50 rounded-3xl p-8 border border-indigo-100 text-center space-y-6">
                <div className="w-20 h-20 bg-indigo-600 rounded-3xl flex items-center justify-center mx-auto shadow-xl shadow-indigo-200 text-white">
                  <Clock size={40} />
                </div>
                
                <div className="space-y-2">
                  <h3 className="text-2xl font-black text-indigo-900">
                    {user.isFasting ? formatFastingTime(fastingTime) : "00:00:00"}
                  </h3>
                  <p className="text-sm text-indigo-600 font-medium">
                    {user.isFasting ? "Currently Fasting" : "Ready to start your fast?"}
                  </p>
                </div>

                <button 
                  onClick={user.isFasting ? endFast : startFast}
                  className={`w-full py-4 rounded-2xl font-bold text-white shadow-xl transition-all active:scale-95 ${
                    user.isFasting ? 'bg-rose-500 shadow-rose-200' : 'bg-indigo-600 shadow-indigo-200'
                  }`}
                >
                  {user.isFasting ? "End Fast & Log" : "Start Fasting Now"}
                </button>
              </div>

              <div className="space-y-4">
                <h3 className="font-bold text-slate-700 flex items-center gap-2">
                  <RotateCcw size={18} className="text-indigo-500" />
                  Fasting History
                </h3>
                
                <div className="space-y-3">
                  {fastingLogs.length > 0 ? (
                    fastingLogs.map(log => (
                      <div key={log.id} className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-100">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center shadow-sm text-indigo-500">
                            <Clock size={20} />
                          </div>
                          <div>
                            <div className="text-sm font-bold text-slate-800">{(log.duration / 60).toFixed(1)}h Fast</div>
                            <div className="text-xs text-slate-500">
                              {new Date(log.startTime).toLocaleDateString()} • {new Date(log.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-black text-indigo-600">+{Math.floor(log.duration / 60) * 10} pts</div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 bg-slate-50 rounded-3xl border border-dashed border-slate-200">
                      <p className="text-sm text-slate-500">No fasting sessions logged yet.</p>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {view === 'settings' && (
            <motion.div 
              key="settings"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="flex-1 p-6 space-y-6 bg-white overflow-y-auto"
            >
              <div className="flex items-center gap-4 mb-8">
                <button onClick={() => setView('chat')} className="p-2 hover:bg-slate-100 rounded-full">
                  <ChevronLeft size={24} />
                </button>
                <h2 className="text-xl font-bold">Settings</h2>
              </div>

              <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100 space-y-4">
                <div className="text-xs text-slate-500 uppercase font-bold tracking-wider mb-2">Profile Setup</div>
                
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">Name</label>
                    <input 
                      type="text" 
                      value={user.name}
                      onChange={(e) => {
                        const newUser = { ...user, name: e.target.value };
                        setUser(newUser);
                      }}
                      className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-500 mb-1">Age</label>
                      <input 
                        type="number" 
                        value={user.age}
                        onChange={(e) => {
                          const age = parseInt(e.target.value) || 0;
                          const tdee = calculateTDEE(user.weight, user.height, age, user.gender, user.activityLevel);
                          setUser({ ...user, age, tdee });
                        }}
                        className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 mb-1">Gender</label>
                      <select 
                        value={user.gender}
                        onChange={(e) => {
                          const gender = e.target.value as 'male' | 'female';
                          const tdee = calculateTDEE(user.weight, user.height, user.age, gender, user.activityLevel);
                          setUser({ ...user, gender, tdee });
                        }}
                        className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-orange-500"
                      >
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">Activity Level</label>
                    <select 
                      value={user.activityLevel}
                      onChange={(e) => {
                        const activityLevel = e.target.value as UserData['activityLevel'];
                        const tdee = calculateTDEE(user.weight, user.height, user.age, user.gender, activityLevel);
                        setUser({ ...user, activityLevel, tdee });
                      }}
                      className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-orange-500"
                    >
                      <option value="sedentary">Sedentary (Office job, little exercise)</option>
                      <option value="light">Lightly Active (1-3 days/week exercise)</option>
                      <option value="moderate">Moderately Active (3-5 days/week exercise)</option>
                      <option value="active">Very Active (6-7 days/week exercise)</option>
                      <option value="extra">Extra Active (Physical job + hard exercise)</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-500 mb-1">Height (cm)</label>
                      <input 
                        type="number" 
                        value={user.height}
                        onChange={(e) => {
                          const height = parseInt(e.target.value) || 0;
                          const tdee = calculateTDEE(user.weight, height, user.age, user.gender, user.activityLevel);
                          setUser({ ...user, height, tdee });
                        }}
                        className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 mb-1">Weight (kg)</label>
                      <input 
                        type="number" 
                        value={user.weight}
                        onChange={(e) => {
                          const weight = parseInt(e.target.value) || 0;
                          const tdee = calculateTDEE(weight, user.height, user.age, user.gender, user.activityLevel);
                          setUser({ ...user, weight, tdee });
                        }}
                        className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-200">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-medium text-slate-600">Calculated TDEE</span>
                      <span className="text-lg font-bold text-orange-600">{user.tdee} kcal</span>
                    </div>
                  </div>
                  <div className="pt-4">
                    <button 
                      onClick={() => {
                        updateUserData(user);
                        addMessage("Profile updated successfully!", 'bot');
                      }}
                      className="w-full bg-orange-500 text-white font-bold py-3 rounded-xl shadow-lg shadow-orange-200 active:scale-95 transition-all flex items-center justify-center gap-2"
                    >
                      <Save size={18} />
                      Save Profile Changes
                    </button>
                  </div>
                </div>
              </div>

              <div className="bg-white p-6 rounded-3xl border border-slate-100 space-y-4">
                <div className="text-xs text-slate-500 uppercase font-bold tracking-wider mb-2">Account</div>
                {firebaseUser ? (
                  <div className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl">
                    <div className="flex items-center gap-3">
                      <img src={firebaseUser.photoURL || ''} alt="" className="w-10 h-10 rounded-full border-2 border-white shadow-sm" />
                      <div>
                        <div className="text-sm font-bold text-slate-800">{firebaseUser.displayName}</div>
                        <div className="text-xs text-slate-500">{firebaseUser.email}</div>
                      </div>
                    </div>
                    <button 
                      onClick={handleSignOut}
                      className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition-colors"
                      title="Sign Out"
                    >
                      <LogOut size={20} />
                    </button>
                  </div>
                ) : (
                  <button 
                    onClick={handleSignIn}
                    className="w-full flex items-center justify-center gap-3 p-4 bg-white border-2 border-slate-100 rounded-2xl hover:border-orange-200 transition-all group"
                  >
                    <div className="w-8 h-8 bg-slate-100 rounded-full flex items-center justify-center group-hover:bg-orange-100 transition-colors">
                      <LogIn size={18} className="text-slate-600 group-hover:text-orange-600" />
                    </div>
                    <span className="text-sm font-bold text-slate-700">Sign in with Google</span>
                  </button>
                )}
              </div>

              <div className="space-y-3">
                <button 
                  onClick={syncHistoryToFile}
                  disabled={isProcessing}
                  className="w-full flex items-center gap-3 p-4 bg-white border border-slate-200 rounded-2xl hover:bg-slate-50 transition-colors text-slate-700 font-medium disabled:opacity-50"
                >
                  <FileText size={20} className="text-orange-500" />
                  Sync History to File
                </button>
                <button 
                  onClick={() => setConfirmModal({
                    show: true,
                    title: 'Reset Today\'s Logs',
                    message: 'Are you sure you want to clear all logs for today? This action cannot be undone.',
                    onConfirm: resetDay,
                    type: 'warning'
                  })}
                  className="w-full flex items-center gap-3 p-4 bg-white border border-slate-200 rounded-2xl hover:bg-slate-50 transition-colors text-slate-700 font-medium"
                >
                  <RotateCcw size={20} className="text-blue-500" />
                  Reset Today's Logs
                </button>
                <button 
                  onClick={() => setConfirmModal({
                    show: true,
                    title: 'Clear All Data',
                    message: 'Are you sure you want to permanently delete all your data and settings? This action is irreversible.',
                    onConfirm: clearDatabase,
                    type: 'danger'
                  })}
                  className="w-full flex items-center gap-3 p-4 bg-white border border-slate-200 rounded-2xl hover:bg-rose-50 hover:border-rose-200 transition-colors text-rose-600 font-medium"
                >
                  <Trash2 size={20} />
                  Clear All Data
                </button>
              </div>

              <div className="pt-8 text-center">
                <p className="text-xs text-slate-400">IndiFuel Pro v1.0.0</p>
                <p className="text-[10px] text-slate-300 mt-1">Made with ❤️ for Indian Nutrition</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Chat Input */}
        {view === 'chat' && (
          <div className="p-4 bg-white border-t border-slate-200">
            <form onSubmit={handleSubmit} className="flex gap-2">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={isProcessing ? "Analyzing..." : "What did you eat?"}
                disabled={isProcessing}
                className="flex-1 bg-slate-100 border-none rounded-2xl px-4 py-3 text-sm focus:ring-2 focus:ring-orange-500 outline-none transition-all disabled:opacity-50"
              />
              <button 
                type="submit"
                disabled={isProcessing}
                className="bg-orange-500 text-white p-3 rounded-2xl shadow-lg shadow-orange-200 active:scale-95 transition-transform disabled:opacity-50"
              >
                {isProcessing ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Send size={20} />
                )}
              </button>
            </form>
          </div>
        )}
      </main>
      </div>
  );
}
