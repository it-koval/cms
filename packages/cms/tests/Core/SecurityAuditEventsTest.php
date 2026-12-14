<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\ORM\EntityManagerInterface;
use Itk\Cms\Content\ContentException;
use Itk\Cms\Entity\Role;
use Itk\Cms\Entity\Setting;
use Itk\Cms\Entity\User;
use Itk\Cms\Mail\MailSettings;
use Itk\Cms\Mcp\ApiTokenService;
use Itk\Cms\Mcp\McpScopes;
use Itk\Cms\Mcp\McpSettings;
use Itk\Cms\Security\TwoFactor\Totp;
use Itk\Cms\Security\TwoFactor\TwoFactorService;
use Itk\Cms\Security\UserAdmin;
use Itk\Cms\Security\UserManager;
use Itk\Cms\Tests\App\RecordingLogger;
use Itk\Cms\Tests\App\TestKernel;
use Itk\Cms\Tests\Core\Fixture\MailSupport;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\Console\Tester\CommandTester;
use Symfony\Component\HttpKernel\KernelInterface;
use Symfony\Component\Security\Core\Authentication\Token\UsernamePasswordToken;

/** @internal */
final class SecurityAuditEventsTest extends WebTestCase
{
    use MailSupport;

    private const PASSWORD = 'password-for-audit-test';

    private KernelBrowser $client;
    /** @var array<string, mixed> */
    private array $previousSettings = [];
    /** @var list<string> */
    private array $roleKeys = [];

    /** @param array<string, mixed> $options */
    protected static function createKernel(array $options = []): KernelInterface
    {
        return new TestKernel('test', true, itk: ['public_url' => 'http://localhost']);
    }

    protected function setUp(): void
    {
        $this->mailerEnv();
        $this->client = static::createClient();
        $this->client->disableReboot();
        $this->client->setServerParameter('REMOTE_ADDR', '10.' . \random_int(1, 250) . '.' . \random_int(1, 250) . '.' . \random_int(1, 250));
        $em = self::getContainer()->get(EntityManagerInterface::class);
        foreach ([MailSettings::KEY, McpSettings::KEY] as $key) {
            $row = $em->find(Setting::class, ['key' => $key, 'locale' => Setting::ALL]);
            if (null !== $row) {
                $this->previousSettings[$key] = $row->value;
            }
        }
        self::getContainer()->get(MailSettings::class)->save(['enabled' => false, 'clearPassword' => true]);
        $this->logger()->records = [];
    }

    protected function tearDown(): void
    {
        $em = self::getContainer()->get(EntityManagerInterface::class);
        self::getContainer()->get('security.token_storage')->setToken(null);
        $em->clear();
        $em->createQuery('DELETE FROM Itk\Cms\Entity\ApiToken t WHERE IDENTITY(t.user) IN (SELECT u.id FROM Itk\Cms\Entity\User u WHERE u.email LIKE :email)')
            ->setParameter('email', 'test-audit-%@example.test')->execute();
        $em->createQuery('DELETE FROM Itk\Cms\Entity\User u WHERE u.email LIKE :email')->setParameter('email', 'test-audit-%@example.test')->execute();
        if ([] !== $this->roleKeys) {
            $em->createQuery('DELETE FROM Itk\Cms\Entity\Role r WHERE r.key IN (:keys)')->setParameter('keys', $this->roleKeys)->execute();
        }
        $em->createQuery('DELETE FROM Itk\Cms\Entity\Setting s WHERE s.key IN (:keys) AND s.locale = :locale')
            ->setParameter('keys', [MailSettings::KEY, McpSettings::KEY])->setParameter('locale', Setting::ALL)->execute();
        foreach ($this->previousSettings as $key => $value) {
            $em->persist(new Setting($key, Setting::ALL, $value));
        }
        $em->flush();
        $this->restoreMailerEnv();
        parent::tearDown();
    }

    private function logger(): RecordingLogger
    {
        $logger = self::getContainer()->get('logger');
        self::assertInstanceOf(RecordingLogger::class, $logger);

        return $logger;
    }

    private function email(string $tag): string
    {
        return 'test-audit-' . $tag . '-' . \bin2hex(\random_bytes(5)) . '@example.test';
    }

    private function user(string $role = Role::EDITOR): User
    {
        return self::getContainer()->get(UserManager::class)->create($this->email('user'), 'Audit fixture person', $role, self::PASSWORD);
    }

    private function signInAdmin(): User
    {
        $actor = $this->user(Role::ADMIN);
        self::getContainer()->get('security.token_storage')->setToken(new UsernamePasswordToken($actor, 'itk_admin', $actor->getRoles()));

        return $actor;
    }

    /** @return list<array{level: string, message: string, context: array<string, mixed>}> */
    private function records(?string $event = null): array
    {
        return \array_values(\array_filter($this->logger()->records, static fn (array $record): bool => 'Security event: {event}' === $record['message'] && (null === $event || $event === ($record['context']['event'] ?? null))));
    }

    /** @return array<string, mixed> */
    private function event(string $event, ?string $target, string $level = 'info'): array
    {
        $records = $this->records($event);
        self::assertCount(1, $records, $event);
        self::assertSame($level, $records[0]['level']);
        $context = $records[0]['context'];
        self::assertSame($event, $context['event']);
        self::assertSame($target, $context['target']);
        foreach (['actor', 'ip', 'source'] as $key) {
            self::assertArrayHasKey($key, $context);
        }

        return $context;
    }

    /** @param list<string> $values */
    private function assertAbsent(array $values): void
    {
        $json = \json_encode($this->records(), \JSON_THROW_ON_ERROR | \JSON_UNESCAPED_SLASHES | \JSON_UNESCAPED_UNICODE);
        foreach ($values as $value) {
            self::assertNotSame('', $value);
            self::assertStringNotContainsString($value, $json);
        }
    }

    private function signIn(string $email, string $password): void
    {
        $this->client->request('GET', '/admin/login');
        self::assertSame(1, \preg_match('/name="_csrf_token" value="([^"]+)"/', (string) $this->client->getResponse()->getContent(), $matches));
        $this->logger()->records = [];
        $this->client->request('POST', '/admin/login', ['_username' => $email, '_password' => $password, '_csrf_token' => $matches[1]]);
        self::assertTrue($this->client->getResponse()->isRedirect());
    }

    private function wrongCode(string $secret): string
    {
        $valid = [];
        for ($step = -2; $step <= 2; ++$step) {
            $valid[] = Totp::code($secret, \time() + $step * Totp::PERIOD);
        }
        foreach (['000000', '111111', '222222', '333333', '999999'] as $code) {
            if (!\in_array($code, $valid, true)) {
                return $code;
            }
        }

        throw new \LogicException('No wrong fixture code found.');
    }

    #[Test]
    public function aWrongPasswordIsAWarningWithoutTheTypedAddress(): void
    {
        $unknown = 'test-audit-nobody@example.test';
        $this->signIn($unknown, 'definitely-wrong');
        $context = $this->event('sign_in_failed', null, 'warning');
        self::assertNull($context['actor']);
        self::assertSame('BadCredentialsException', $context['reason']);
        self::assertSame('itk_admin', $context['firewall']);
        $this->assertAbsent([$unknown, 'definitely-wrong']);

        $user = $this->user();
        $this->signIn($user->email, 'definitely-wrong');
        $context = $this->event('sign_in_failed', $user->id, 'warning');
        self::assertNull($context['actor']);
        self::assertSame('BadCredentialsException', $context['reason']);
        $this->assertAbsent([$user->email, $user->name, 'definitely-wrong']);
    }

    #[Test]
    public function aSignInIsRecorded(): void
    {
        $user = $this->user();
        $this->signIn($user->email, self::PASSWORD);

        $context = $this->event('sign_in', $user->id);
        self::assertSame($user->id, $context['actor']);
        self::assertSame('http', $context['source']);
        self::assertSame('itk_admin', $context['firewall']);
        $this->assertAbsent([$user->email, $user->name, self::PASSWORD]);
    }

    #[Test]
    public function settingAPasswordIsRecordedOnceAndWithoutIt(): void
    {
        $user = $this->user();
        self::assertSame([], $this->records(), 'Creating a user directly is not an invitation.');
        self::getContainer()->get(UserManager::class)->setPassword($user, 'a-new-long-password-1');

        $this->event('password_set', $user->id);
        self::assertCount(1, $this->records());
        $this->assertAbsent(['a-new-long-password-1', (string) $user->passwordHash, $user->email]);
    }

    #[Test]
    public function twoFactorEventsAreRecorded(): void
    {
        $user = $this->user();
        $factor = self::getContainer()->get(TwoFactorService::class);
        $secret = $factor->startSetup($user, 'Audit fixture')['secret'];
        self::assertSame([], $this->records());
        $code = Totp::code($secret, \time());
        $codes = $factor->enable($user, $code);
        $this->event('two_factor_enabled', $user->id);
        $wrong = $this->wrongCode($secret);
        self::assertFalse($factor->verify($user, $wrong));
        $this->event('two_factor_failed', $user->id, 'warning');
        $newCodes = $factor->regenerateRecoveryCodes($user, self::PASSWORD);
        $this->event('recovery_codes_regenerated', $user->id);
        $factor->disable($user, self::PASSWORD);
        $this->event('two_factor_disabled', $user->id);
        $before = $this->records();
        self::assertFalse($factor->reset($user));
        self::assertFalse($factor->verify($user, '000000'));
        self::assertSame($before, $this->records(), 'An absent factor causes neither a reset nor a failed-code event.');

        $secondSecret = $factor->startSetup($user, 'Audit fixture')['secret'];
        $secondCode = Totp::code($secondSecret, \time());
        $secondCodes = $factor->enable($user, $secondCode);
        self::assertTrue($factor->reset($user));
        $this->event('two_factor_reset', $user->id);
        $this->assertAbsent([$secret, $secondSecret, $code, $secondCode, $wrong, self::PASSWORD, ...$codes, ...$newCodes, ...$secondCodes]);
    }

    #[Test]
    public function aLockedFactorRecordsWarningsForTheLockAndFurtherAttempts(): void
    {
        $user = $this->user();
        $factor = self::getContainer()->get(TwoFactorService::class);
        $secret = $factor->startSetup($user, 'Audit fixture')['secret'];
        $codes = $factor->enable($user, Totp::code($secret, \time()));
        $this->logger()->records = [];
        $wrong = $this->wrongCode($secret);
        for ($attempt = 0; $attempt < 4; ++$attempt) {
            self::assertFalse($factor->verify($user, $wrong));
        }
        self::assertCount(4, $this->records('two_factor_failed'));
        foreach ([$wrong, Totp::code($secret, \time() + Totp::PERIOD)] as $code) {
            $this->logger()->records = [];
            try {
                $factor->verify($user, $code);
                self::fail('The fifth wrong answer and every attempt while locked must be refused.');
            } catch (ContentException $error) {
                self::assertSame(429, $error->status());
            }
            $this->event('two_factor_locked', $user->id, 'warning');
            self::assertSame([], $this->records('two_factor_failed'));
            $this->assertAbsent([$secret, $code, ...$codes]);
        }
    }

    #[Test]
    public function userAdminEventsAreRecorded(): void
    {
        $actor = $this->signInAdmin();
        $admin = self::getContainer()->get(UserAdmin::class);
        $role = $admin->createRole(['name' => 'test-audit-role-' . \bin2hex(\random_bytes(4))]);
        $this->roleKeys[] = $role['id'];
        self::assertSame($role['id'], $this->event('role_created', null)['role']);
        $admin->updateRole($role['id'], ['description' => 'Audit fixture role description']);
        self::assertSame($role['id'], $this->event('role_updated', null)['role']);
        $email = $this->email('invited');
        $invited = $admin->invite(['email' => $email, 'name' => 'Audit invited fixture', 'roleId' => Role::EDITOR]);
        $context = $this->event('user_invited', $invited['id']);
        self::assertSame($actor->id, $context['actor']);
        self::assertSame(Role::EDITOR, $context['role']);
        $admin->update($invited['id'], ['roleId' => $role['id']]);
        $context = $this->event('user_updated', $invited['id']);
        self::assertSame(Role::EDITOR, $context['role_from']);
        self::assertSame($role['id'], $context['role_to']);
        self::assertFalse($context['email_changed']);
        $before = $this->records();
        $admin->update($invited['id'], ['name' => 'Audit renamed fixture']);
        self::assertSame($before, $this->records());
        $admin->setBlocked($invited['id'], true);
        $this->event('user_blocked', $invited['id']);
        $admin->setBlocked($invited['id'], false);
        $this->event('user_unblocked', $invited['id']);
        $admin->removeRole($role['id'], Role::EDITOR);
        $context = $this->event('role_removed', null);
        self::assertSame($role['id'], $context['role']);
        self::assertSame(1, $context['moved']);
        $admin->removeUser($invited['id']);
        $this->event('user_removed', $invited['id']);
        $this->assertAbsent([$actor->email, $actor->name, $email, 'Audit invited fixture', 'Audit renamed fixture', $role['name'], $invited['password']]);
    }

    #[Test]
    public function anEmailChangeAndABuiltinRoleUpdateAreRecorded(): void
    {
        $this->signInAdmin();
        $user = $this->user();
        $email = $user->email;
        $admin = self::getContainer()->get(UserAdmin::class);
        $admin->update($user->id, ['email' => $this->email('changed')]);
        $context = $this->event('user_updated', $user->id);
        self::assertTrue($context['email_changed']);
        self::assertSame(Role::EDITOR, $context['role_from']);
        self::assertSame(Role::EDITOR, $context['role_to']);
        $this->assertAbsent([$email, $user->email]);

        $admin->updateRole(Role::EDITOR, ['require2fa' => $admin->getRole(Role::EDITOR)['require2fa']]);
        self::assertSame(Role::EDITOR, $this->event('role_updated', null)['role']);
    }

    #[Test]
    public function aPasswordResetWithoutMailIsRecordedAsPasswordSet(): void
    {
        $this->signInAdmin();
        $user = $this->user();
        $result = self::getContainer()->get(UserAdmin::class)->resetPassword($user->id);

        self::assertFalse($result['emailed']);
        $this->event('password_set', $user->id);
        self::assertSame([], $this->records('password_reset_sent'));
        $this->assertAbsent([$result['password'], $user->email, (string) $user->passwordHash]);
    }

    #[Test]
    public function aPasswordResetWithMailIsRecordedWithoutSettingAPassword(): void
    {
        $this->signInAdmin();
        self::getContainer()->get(MailSettings::class)->save(['enabled' => true, 'host' => '127.0.0.1', 'port' => 1, 'encryption' => 'none', 'username' => '', 'clearPassword' => true, 'fromAddress' => 'test-audit-sender@example.test']);
        $user = $this->user();
        $result = self::getContainer()->get(UserAdmin::class)->resetPassword($user->id);

        self::assertTrue($result['emailed']);
        self::assertFalse($this->event('password_reset_sent', $user->id)['invited']);
        self::assertSame([], $this->records('password_set'));
        self::assertCount(1, self::getContainer()->get('messenger.transport.async')->getSent());
        $this->assertAbsent([$user->email, (string) $user->passwordHash]);
    }

    #[Test]
    public function anAiKeyIsRecordedWithoutItsValue(): void
    {
        $user = $this->user();
        $tokens = self::getContainer()->get(ApiTokenService::class);
        $made = $tokens->create($user, 'test key', [McpScopes::READ], 30);
        $context = $this->event('api_key_created', $user->id);
        self::assertSame($made['token']->id, $context['token']);
        self::assertSame([McpScopes::READ], $context['scopes']);
        self::assertSame(30, $context['expires_days']);
        $tokens->revoke($made['token']);
        $tokens->revoke($made['token']);
        self::assertSame($made['token']->id, $this->event('api_key_revoked', $user->id)['token']);
        $this->assertAbsent([$made['plain'], ApiTokenService::hash($made['plain']), $user->email, 'test key']);
    }

    #[Test]
    public function theConsoleCommandsAreRecordedAsCli(): void
    {
        $user = $this->user();
        $application = new Application(self::$kernel);
        $password = new CommandTester($application->find('itk:user:password'));
        self::assertSame(0, $password->execute(['email' => $user->email, '--password' => 'audit-console-password-1'], ['interactive' => false]), $password->getDisplay());
        $context = $this->event('password_set', $user->id);
        self::assertSame('cli', $context['source']);
        self::assertNull($context['actor']);
        $factor = self::getContainer()->get(TwoFactorService::class);
        $secret = $factor->startSetup($user, 'Audit fixture')['secret'];
        $codes = $factor->enable($user, Totp::code($secret, \time()));
        $reset = new CommandTester($application->find('itk:user:reset-2fa'));
        self::assertSame(0, $reset->execute(['email' => $user->email], ['interactive' => false]), $reset->getDisplay());
        $context = $this->event('two_factor_reset', $user->id);
        self::assertSame('cli', $context['source']);
        self::assertNull($context['actor']);
        $this->assertAbsent([$secret, ...$codes, 'audit-console-password-1', $user->email]);
    }

    #[Test]
    public function aKeySignInIsNotASecurityEvent(): void
    {
        self::getContainer()->get(McpSettings::class)->setEnabled(true);
        $made = self::getContainer()->get(ApiTokenService::class)->create($this->user(), 'test key', [McpScopes::READ], 30);
        $this->logger()->records = [];
        $this->client->request('POST', '/mcp', [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_AUTHORIZATION' => 'Bearer ' . $made['plain']], '{"jsonrpc":"2.0","id":1,"method":"ping"}');

        self::assertResponseIsSuccessful();
        self::assertSame([], $this->records(), 'AI key sign-ins belong to the MCP audit channel.');
        $this->client->request('POST', '/mcp', [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_AUTHORIZATION' => 'Bearer itk_' . \str_repeat('a', 43)], '{"jsonrpc":"2.0","id":1,"method":"ping"}');
        self::assertResponseStatusCodeSame(401);
        self::assertSame([], $this->records(), 'Rejected AI keys must not produce password sign-in events either.');
    }
}
