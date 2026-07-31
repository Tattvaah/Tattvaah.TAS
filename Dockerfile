# --- build stage ---
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# --- serve stage (nginx). Optional: the recommended Render deploy is a Static Site. ---
FROM nginx:alpine
ENV PORT=8080
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
# The nginx image entrypoint runs envsubst on templates using defined env vars ($PORT).
CMD ["nginx", "-g", "daemon off;"]
