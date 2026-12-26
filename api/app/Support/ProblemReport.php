<?php

namespace App\Support;

use Sentry\Event;
use Sentry\ExceptionDataBag;

/** What Sentry is told about a problem on the server. docs/contract.md says the same in words. */
final class ProblemReport
{
    /** Makes a new report with only what is listed here. Whatever else Sentry adds, now or later, stays on the server. */
    public static function onlyTheProblem(Event $event): Event
    {
        $report = Event::createEvent($event->getId())
            ->setTimestamp($event->getTimestamp())
            ->setLevel($event->getLevel())
            ->setEnvironment($event->getEnvironment())
            ->setRelease($event->getRelease())
            ->setSdkIdentifier($event->getSdkIdentifier())
            ->setSdkVersion($event->getSdkVersion())
            // The address as it is written in routes/api.php, so without the id of a shed.
            ->setTransaction(request()->route()?->uri());

        return $report->setExceptions(array_map(self::withoutPersonalDetails(...), $event->getExceptions()));
    }

    private static function withoutPersonalDetails(ExceptionDataBag $problem): ExceptionDataBag
    {
        foreach ($problem->getStacktrace()?->getFrames() ?? [] as $step) {
            $step->setVars([]);
        }

        return $problem->setValue((string) preg_replace(
            // PostgreSQL repeats a whole row after "DETAIL:". The part in brackets that Laravel adds has only question marks.
            ['/\s*DETAIL:.*?(?=\(Connection:|$)/s', '/[^\s"\'<>()=,;:]+(@|%40)[^\s"\'<>()=,;:]+/i'],
            [' ', '[email]'],
            $problem->getValue(),
        ));
    }
}
