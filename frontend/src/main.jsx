import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import axios from 'axios'

// Setup Axios Interceptor to always attach the x-teacher-id header
axios.interceptors.request.use((config) => {
  const teacherId = localStorage.getItem('teacherId');
  if (teacherId) {
    config.headers['x-teacher-id'] = teacherId;
  }
  return config;
}, (error) => {
  return Promise.reject(error);
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
