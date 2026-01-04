FROM denoland/deno:2.1.4

WORKDIR /app

# Copy application files
COPY server/ ./server/
COPY public/ ./public/
COPY sql/ ./sql/
COPY deno.json ./

# Cache dependencies
RUN deno cache server/main.ts

# Expose port
EXPOSE 8000

# Run the server
CMD ["deno", "run", "--allow-net", "--allow-read", "--allow-env", "server/main.ts"]
