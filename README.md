# 🏨 Hotel Management System

Sistema integral de gestión hotelera con 3 roles diferenciados (Administrador, Recepción, Limpieza).

## 📊 Estado del proyecto

- ✅ **Fase 1** — Base de datos MySQL con datos reales del cliente
- ✅ **Fase 2** — Backend Node.js + Express + Socket.IO
- 🚧 **Fase 3** — Frontend React (setup base + login funcional)

## 📁 Estructura

```
hotel-system/
├── database/    ← BD MySQL
├── backend/     ← API Node
└── frontend/    ← React app
```

## 🚀 Inicio rápido

### Backend (terminal 1)
```bash
cd backend
npm run dev    # http://localhost:3000
```

### Frontend (terminal 2)
```bash
cd frontend
npm install    # primera vez
cp .env.example .env
npm run dev    # http://localhost:5173
```

## 🔑 Login de prueba

| Usuario     | Contraseña  | Rol             |
|-------------|-------------|-----------------|
| `admin`     | `admin123`  | Administrador   |
| `recep1`    | `recep123`  | Recepcionista   |
| `limpieza1` | `limp123`   | Limpieza        |

## 📚 Documentación detallada

- [Base de datos](./database/README.md)
- [Backend](./backend/README.md)
- [Frontend](./frontend/README.md)
