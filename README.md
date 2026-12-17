# LaptopHub — Multi-Shop Laptop Marketplace

A dual-login laptop marketplace with **Customer** and **Business (Shopkeeper)** portals, shop-isolated inventory management, out-of-stock controls, and Amazon-style hardware filters.

## How to Share a Public Link (Opens on Any Phone or Laptop Without the Project Folder)

`http://localhost:3000` only works on the computer running the server. To share a real `https://...` link that works on any phone or laptop anywhere:

### Option 1: Permanent 24/7 Cloud Link (Recommended — Works Even When Your PC Is Off)

Deploy to **Render** or **Railway** (this repo includes `Dockerfile` and `render.yaml`):

1. Push this folder to a GitHub repository:
   ```powershell
   git init
   git add .
   git commit -m "Initial LaptopHub app"
   ```
   (Create a new repo on GitHub and push to it.)
2. Go to [render.com](https://render.com) -> **New +** -> **Blueprint** (or **Web Service**) -> connect your GitHub repo.
3. Render automatically builds from `Dockerfile` / `render.yaml` and gives you a permanent public URL like:
   `https://laptophub-marketplace.onrender.com`
   > Note: On Render's free tier, the container filesystem resets when sleeping/redeploying. Attach a Render Disk mounted at `/app/data` (or use Railway with a Volume at `/app/data`) if you want shopkeeper edits to persist across restarts.

### Option 2: Instant Shareable Link From Your PC (Using `ngrok`, Already Installed)

If you want a quick public link right now while your computer stays on:

1. Terminal 1 — start the app:
   ```powershell
   npm start
   ```
2. Terminal 2 — open a public HTTPS tunnel:
   ```powershell
   ngrok http 3000
   ```
3. Share the `https://xxxx.ngrok-free.app` URL shown by `ngrok` — it opens on any phone or laptop anywhere while both terminals stay open.
   *(If you haven't linked an ngrok account before, run `ngrok config add-authtoken <YOUR_TOKEN>` once from your free dashboard at https://dashboard.ngrok.com.)*
