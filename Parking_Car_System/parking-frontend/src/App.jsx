import { useEffect } from "react";
import AppRoutes from "./routes/AppRoutes";
import { initializeTheme } from "./utils/theme";
import { ToastProvider } from "./ui/components/Toast";
import { ConfirmProvider } from "./ui/components/ConfirmDialog";
import ParkingAssistantWidget from "./components/ParkingAssistantWidget";

function App() {
  useEffect(() => {
    initializeTheme();
  }, []);

  return (
    <ToastProvider>
      <ConfirmProvider>
        <AppRoutes />
        <ParkingAssistantWidget />
      </ConfirmProvider>
    </ToastProvider>
  );
}

export default App;
