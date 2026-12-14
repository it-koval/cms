<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\ORM\EntityManagerInterface;
use Itk\Cms\Content\ContentException;
use Itk\Cms\Content\SettingsService;
use Itk\Cms\Entity\Revision;
use Itk\Cms\Entity\Role;
use Itk\Cms\History\HistoryAdmin;
use Itk\Cms\Resource\ResourceRegistry;
use Itk\Cms\Tests\Core\Fixture\RawSettings;
use Itk\Cms\Tests\Core\Fixture\ResourceKernelTestCase;
use PHPUnit\Framework\Attributes\Test;

/** @internal */
final class RawSettingsGuardTest extends ResourceKernelTestCase
{
    protected function prepare(): void
    {
        self::getContainer()->get(ResourceRegistry::class)->add(new RawSettings());
        parent::prepare();
    }

    #[Test]
    public function aUserWithoutTheRightToManageUsersCannotWriteARawSetting(): void
    {
        $this->withSettingsEditor(function (SettingsService $settings): void {
            $before = $settings->get('testRawCode');
            $this->assertForbidden(static fn () => $settings->update(['testRawCode' => '<script>1</script>']));

            self::assertSame($before, $settings->get('testRawCode'));
            self::assertSame(0, self::getContainer()->get(EntityManagerInterface::class)->getRepository(Revision::class)->count(['resourceKey' => 'test_raw_settings']));
        });
    }

    #[Test]
    public function anAdministratorMayWriteARawSetting(): void
    {
        $this->signIn('admin');
        $settings = self::getContainer()->get(SettingsService::class);
        $settings->update(['testRawCode' => '<script>1</script>']);

        self::assertSame('<script>1</script>', $settings->get('testRawCode'));
    }

    #[Test]
    public function aUserMayKeepOrClearARawSetting(): void
    {
        $this->withSettingsEditor(function (SettingsService $settings): void {
            $this->signIn('admin');
            $settings->update(['testRawCode' => '<b>1</b>']);
            $this->signIn('test_raw_settings_editor');

            $settings->update(['testRawCode' => '<b>1</b>', 'testRawPlain' => 'x']);
            self::assertSame('<b>1</b>', $settings->get('testRawCode'));
            self::assertSame('x', $settings->get('testRawPlain'));
            $settings->update(['testRawCode' => '']);
            self::assertSame('', $settings->get('testRawCode'));
        });
    }

    #[Test]
    public function aUserCannotChangeARawFieldInsideAList(): void
    {
        $this->withSettingsEditor(function (SettingsService $settings): void {
            $this->signIn('admin');
            $settings->update(['testRawItems' => [['name' => 'Before', 'code' => '<b>1</b>']]]);
            $before = $settings->get('testRawItems');
            self::assertIsArray($before);
            self::assertCount(1, $before);
            $this->signIn('test_raw_settings_editor');

            $changed = $before;
            $changed[0]['code'] = '<script>2</script>';
            $this->assertForbidden(static fn () => $settings->update(['testRawItems' => $changed]));
            self::assertSame($before, $settings->get('testRawItems'));

            $renamed = $before;
            $renamed[0]['name'] = 'After';
            $settings->update(['testRawItems' => $renamed]);
            self::assertSame($renamed, $settings->get('testRawItems'));
        });
    }

    #[Test]
    public function aPlainSettingStillSavesForAUserWithTheRole(): void
    {
        $this->withSettingsEditor(static function (SettingsService $settings): void {
            $settings->update(['testRawPlain' => 'Plain value']);

            self::assertSame('Plain value', $settings->get('testRawPlain'));
        });
    }

    #[Test]
    public function theConsoleIsNotChecked(): void
    {
        self::getContainer()->get('security.token_storage')->setToken(null);
        $settings = self::getContainer()->get(SettingsService::class);
        $settings->update(['testRawCode' => '<script>1</script>']);

        self::assertSame('<script>1</script>', $settings->get('testRawCode'));
    }

    #[Test]
    public function restoringARawValueFromHistoryNeedsTheRightToManageUsers(): void
    {
        $this->withSettingsEditor(function (SettingsService $settings): void {
            $this->signIn('admin');
            $settings->update(['testRawCode' => '<b>current</b>']);
            $em = self::getContainer()->get(EntityManagerInterface::class);
            $revision = new Revision(Revision::SETTINGS, 'test_raw_settings', 'test_raw_settings', 'ru', Revision::EDIT);
            $revision->snapshot = ['testRawCode' => '<script>old</script>'];
            $em->persist($revision);
            $em->flush();
            $count = $em->getRepository(Revision::class)->count(['resourceKey' => 'test_raw_settings']);
            $this->signIn('test_raw_settings_editor');
            self::assertNotNull($revision->id);

            $history = self::getContainer()->get(HistoryAdmin::class);
            $this->assertForbidden(static fn () => $history->restore($revision->id));
            self::assertSame('<b>current</b>', $settings->get('testRawCode'));
            self::assertSame($count, $em->getRepository(Revision::class)->count(['resourceKey' => 'test_raw_settings']));

            $same = new Revision(Revision::SETTINGS, 'test_raw_settings', 'test_raw_settings', 'ru', Revision::EDIT);
            $same->snapshot = ['testRawCode' => '<b>current</b>'];
            $em->persist($same);
            $em->flush();
            self::assertNotNull($same->id);
            $history->restore($same->id);
            self::assertSame('<b>current</b>', $settings->get('testRawCode'));
        });
    }

    /** @param \Closure(SettingsService): void $test */
    private function withSettingsEditor(\Closure $test): void
    {
        $em = self::getContainer()->get(EntityManagerInterface::class);
        $em->getConnection()->beginTransaction();
        try {
            $role = new Role('test_raw_settings_editor', 'Raw settings editor');
            $role->perms = ['set:test_raw_settings' => ['view', 'edit']];
            $em->persist($role);
            $em->flush();
            $this->signIn($role->key);
            $test(self::getContainer()->get(SettingsService::class));
        } finally {
            $em->getConnection()->rollBack();
            $em->clear();
        }
    }

    private function assertForbidden(\Closure $write): void
    {
        try {
            $write();
            self::fail('A settings editor cannot add or change raw HTML.');
        } catch (ContentException $e) {
            self::assertSame(403, $e->status());
        }
    }
}
