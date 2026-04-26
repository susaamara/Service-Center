@echo off
echo Starting POS Server and Client in the same window...
echo.
echo Server will run on port 5052
echo Client will run on port 3000
echo.
echo Press Ctrl+C to stop both servers
echo.
taskkill /F /IM node.exe 2>nul
npm run both

