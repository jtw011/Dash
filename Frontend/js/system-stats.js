// ====================
// System Stats
// ====================

async function loadSystemStats() {

    try {

        const response =
            await fetch("http://localhost:3000/api/system-stats");

        if (!response.ok) {
            throw new Error(`Server returned ${response.status}`);
        }

        const stats = await response.json();

        console.log("System stats:", stats);

        // CPU
        document.getElementById("cpu-value").textContent =
            `${stats.cpu}%`;

        document.getElementById("cpu-bar").style.width =
            `${stats.cpu}%`;


        // Memory
        document.getElementById("memory-value").textContent =
            `${stats.memory}%`;

        document.getElementById("memory-bar").style.width =
            `${stats.memory}%`;


        // Storage
        document.getElementById("storage-value").textContent =
            `${stats.storage} GB / ${stats.storageTotal} GB`;

        const storagePercent =
            (stats.storage / stats.storageTotal) * 100;

        document.getElementById("storage-bar").style.width =
            `${storagePercent}%`;


        // Temperature
        document.getElementById("temperature-value").textContent =
            stats.temperature !== null
                ? `${stats.temperature}°C`
                : "N/A";


        // Uptime
        document.getElementById("uptime-value").textContent =
            stats.uptime;

    } catch (error) {

        console.error("System stats error:", error);

    }
}

loadSystemStats();

setInterval(loadSystemStats, 5000);