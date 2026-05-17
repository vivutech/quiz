import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';
import { SystemSettingsController } from './system/system-settings.controller';
import { SystemSettingsService } from './system/system-settings.service';
import { ExamThemesController } from './exam-themes/exam-themes.controller';
import { ExamThemesService } from './exam-themes/exam-themes.service';
import { SeoOverridesController } from './seo-overrides/seo-overrides.controller';
import { SeoOverridesService } from './seo-overrides/seo-overrides.service';
import { PublicConfigController } from './public-config/public-config.controller';
import { NavMenusController } from './nav-menus/nav-menus.controller';
import { NavMenusService } from './nav-menus/nav-menus.service';

@Module({
  imports: [PrismaModule],
  controllers: [
    SettingsController,
    SystemSettingsController,
    ExamThemesController,
    SeoOverridesController,
    PublicConfigController,
    NavMenusController,
  ],
  providers: [
    SettingsService,
    SystemSettingsService,
    ExamThemesService,
    SeoOverridesService,
    NavMenusService,
  ],
  exports: [SystemSettingsService, ExamThemesService, SeoOverridesService, NavMenusService],
})
export class SettingsModule {}
