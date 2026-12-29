FROM node:22-slim

WORKDIR /usr/src/app
COPY package.json yarn.lock ./

RUN yarn install --frozen-lockfile --production
COPY . .

# safety dumps of a restore land here; a mounted folder must be writable by the node user (uid 1000)
RUN mkdir -p safety-dumps && chown node:node safety-dumps

USER node

CMD ["node", "index.js"]
