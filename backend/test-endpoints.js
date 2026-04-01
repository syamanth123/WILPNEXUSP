const http = require("http");

function makeRequest(path, method = "GET", body = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: "127.0.0.1",
      port: 5000,
      path: path,
      method: method,
      headers: {
        "Content-Type": "application/json"
      }
    };

    const req = http.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => { data += chunk; });
      res.on("end", () => {
        resolve({
          status: res.statusCode,
          body: data ? JSON.parse(data) : null
        });
      });
    });

    req.on("error", reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

(async () => {
  try {
    console.log("1. Seeding database...");
    const seedResult = await makeRequest("/api/auth/seed", "POST");
    console.log("Status:", seedResult.status);
    console.log("Response:", seedResult.body);
    console.log();

    console.log("2. Testing /api/auth/mock-login?role=student...");
    const loginResult = await makeRequest("/api/auth/mock-login?role=student");
    console.log("Status:", loginResult.status);
    console.log("Response:", loginResult.body);
    process.exit(0);
  } catch (err) {
    console.error("Error:", err.message);
    process.exit(1);
  }
})();
