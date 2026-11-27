import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient } from 'redis';
@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client;
  constructor(private readonly configService: ConfigService) {
    this.client = createClient({
      url: this.configService.getOrThrow('REDIS_URL'),
    });
  }
  

  async onModuleInit() {
    await this.client.connect();
  }

  async onModuleDestroy() {
    await this.client.quit();
  }

  async get(key: string) {
    return this.client.get(key);
  }
  async set(key: string, value: string, ttl?: number) {
    if (ttl !== undefined) {
      return this.client.set(key, value, { EX: ttl });
    } else {
      return this.client.set(key, value);
    }
  }
  async del(key: string) {
    return this.client.del(key);
  }

  async delByPattern(pattern: string) {
    const keys = await this.client.keys(pattern);

    if (keys.length > 0) {
      return this.client.del(keys);
    }
  }
}
