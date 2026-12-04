import { Module } from '@nestjs/common';
import { EssaysModule } from '../essays/essays.module';
import { HintsModule } from '../hints/hints.module';
import { MistakesModule } from '../mistakes/mistakes.module';
import { McpController } from './mcp.controller';
import { McpTools } from './mcp-tools';

@Module({
  imports: [EssaysModule, HintsModule, MistakesModule],
  controllers: [McpController],
  providers: [McpTools],
})
export class McpModule {}
