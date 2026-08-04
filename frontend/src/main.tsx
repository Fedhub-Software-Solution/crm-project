import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { store } from './app/store';
import App from './app/App';
import './shared/styles/index.css';

const theme = createTheme({
  palette: {
    primary: { main: '#2563eb', dark: '#1d4ed8' },
  },
  typography: {
    fontFamily: '"Helvetica Neue", Helvetica, Inter, Arial, sans-serif',
  },
  shape: { borderRadius: 8 },
});

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <Provider store={store}>
      <ThemeProvider theme={theme}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </ThemeProvider>
    </Provider>
  </React.StrictMode>
);
