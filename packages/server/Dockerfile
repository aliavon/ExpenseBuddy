FROM node:22-alpine AS base

WORKDIR /home/app

COPY package.json yarn.lock ./

# docker-compose.dev.yml builds this stage: all dependencies, nodemon reloads on changes
FROM base AS dev

RUN yarn install --frozen-lockfile

COPY . .

EXPOSE 8000

CMD ["yarn", "start"]

# The last stage is the default build target: production dependencies only, no nodemon
FROM base AS production

# production mode: required secrets, quiet errors, no GraphiQL, JSON logs without pino-pretty
ENV NODE_ENV=production

RUN yarn install --frozen-lockfile --production && yarn cache clean

COPY . .

EXPOSE 8000

CMD ["node", "index.js"]
