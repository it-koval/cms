<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\ORM\EntityManagerInterface;
use Itk\Cms\Entity\Request;
use Itk\Cms\Entity\Role;
use Itk\Cms\Entity\User;
use Itk\Cms\Security\UserManager;
use Itk\Cms\Tests\App\RecordingLogger;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class RequestDeleteApiTest extends WebTestCase
{
    private KernelBrowser $client;
    private EntityManagerInterface $em;
    private Request $request;
    private string $csrf = '';

    protected function setUp(): void
    {
        $this->client = self::createClient();
        $this->client->disableReboot();
        $this->em = self::getContainer()->get(EntityManagerInterface::class);
        $this->em->getConnection()->beginTransaction();
        $this->request = new Request('ret-test-' . \bin2hex(\random_bytes(6)));
        $this->request->name = 'Test visitor';
        $this->request->phone = '+10000000000';
        $this->em->persist($this->request);
        $this->em->flush();
    }

    protected function tearDown(): void
    {
        $this->em->getConnection()->rollBack();
        parent::tearDown();
    }

    #[Test]
    public function anAdministratorDeletesARequest(): void
    {
        $this->signIn(Role::ADMIN);
        $path = 'requests/' . $this->request->id;
        $total = $this->api('GET', 'requests/counts')['total'];
        self::assertSame(['ok' => true], $this->api('DELETE', $path));
        $this->api('GET', $path, 404);
        self::assertSame($total - 1, $this->api('GET', 'requests/counts')['total']);
        $this->api('DELETE', $path, 404);
    }

    #[Test]
    public function deletingNeedsTheDeleteRight(): void
    {
        $path = 'requests/' . $this->request->id;
        $this->api('DELETE', $path, 401);
        foreach ([Role::EDITOR, Role::REQUESTS, Role::AUTHOR] as $role) {
            $this->signIn($role);
            $this->api('DELETE', $path, 403);
            self::assertSame(1, (int) $this->em->getConnection()->fetchOne('SELECT COUNT(*) FROM itk_request WHERE id = ?', [$this->request->id]));
        }
    }

    #[Test]
    public function theRequestsAreaOffersDeleteAndOnlyAdministratorsHaveItByDefault(): void
    {
        $this->signIn(Role::ADMIN);
        $areas = \array_column($this->api('GET', 'schema')['permissionAreas'], 'actions', 'key');
        self::assertSame(['view', 'edit', 'delete'], $areas['requests']);
        self::assertContains('delete', $this->api('GET', 'me')['perms']['requests']);
        $this->signIn(Role::REQUESTS);
        self::assertSame(['view', 'edit'], $this->api('GET', 'me')['perms']['requests']);
        $this->signIn(Role::EDITOR);
        self::assertSame(['view'], $this->api('GET', 'me')['perms']['requests']);
    }

    #[Test]
    public function deletingAnUnknownRequestIs404(): void
    {
        $this->signIn(Role::ADMIN);
        $this->api('DELETE', 'requests/2147483647', 404);
    }

    #[Test]
    public function theDeletionIsLoggedWithoutPersonalData(): void
    {
        $user = $this->signIn(Role::ADMIN);
        $logger = self::getContainer()->get('logger');
        self::assertInstanceOf(RecordingLogger::class, $logger);
        $logger->records = [];
        $this->api('DELETE', 'requests/' . $this->request->id);

        $entries = \array_filter($logger->records, static fn (array $row): bool => 'ITK CMS: request deleted.' === $row['message']);
        self::assertSame([['level' => 'info', 'message' => 'ITK CMS: request deleted.', 'context' => ['requestId' => $this->request->id, 'userId' => $user->id]]], \array_values($entries));
        $log = \json_encode($entries, \JSON_THROW_ON_ERROR);
        self::assertStringNotContainsString((string) $this->request->name, $log);
        self::assertStringNotContainsString((string) $this->request->phone, $log);
    }

    private function signIn(string $role): User
    {
        $user = self::getContainer()->get(UserManager::class)->create('test-' . $this->request->form . '-' . $role . '@example.com', 'Reader', $role, 'password-for-test');
        $this->client->loginUser($user, 'itk_admin');
        $this->client->request('GET', '/admin');
        self::assertResponseIsSuccessful();
        self::assertSame(1, \preg_match('/"csrf":"([a-f0-9]+)"/', (string) $this->client->getResponse()->getContent(), $matches));
        $this->csrf = $matches[1];

        return $user;
    }

    /** @return array<string, mixed> */
    private function api(string $method, string $path, int $status = 200): array
    {
        $this->client->request($method, '/admin/api/' . $path, server: ['CONTENT_TYPE' => 'application/json', 'HTTP_X_CSRF_TOKEN' => $this->csrf]);
        $response = $this->client->getResponse();
        self::assertSame($status, $response->getStatusCode(), (string) $response->getContent());

        return (array) \json_decode((string) $response->getContent(), true, flags: \JSON_THROW_ON_ERROR);
    }
}
