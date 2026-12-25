<?php

/*
 * The WhatsApp messages Mkreativity sends (App\Support\WhatsAppReminder), as
 * Meta must approve them: each key is the template's name, `body` its words
 * and {{1}}, {{2}} what is filled in, in order. The words here are also what
 * the message log keeps, so a change here goes back to Meta for approval,
 * under a new name. `php artisan whatsapp:templates` prints them to submit.
 *
 * They show on a locked phone, so they name the job and the date, never a
 * fee, a person or a link that opens the job.
 */
return [
    'category' => 'UTILITY',
    'footer' => 'You asked for these. Turn them off under Your Work.',
    // The same address for everyone: Your work, which asks them to sign in.
    'button' => ['text' => 'Open Your Work', 'path' => '/jobs'],
    'templates' => [
        'mkr_sign' => [
            'body' => 'Your signature is needed for {{1}}. Version {{2}} of the licence is waiting for you to read and sign. The link is in the email we’ve just sent you.',
            'example' => ['Coastal Linen', '2'],
        ],
        'mkr_pay_soon' => [
            'body' => 'Your pay for {{1}} is due to reach you by {{2}}. The brand pays you directly.',
            'example' => ['Coastal Linen', '10 January 2027'],
        ],
        'mkr_pay_late' => [
            'body' => 'Your pay for {{1}} was due by {{2}}, and it hasn’t all been recorded yet. The job’s owners have been told too. If you’ve been paid, tell them so they can record it.',
            'example' => ['Coastal Linen', '10 January 2027'],
        ],
        'mkr_team_pay' => [
            'body' => 'Payments for {{1}} need a look: {{2}} due within three days or late. Who and when is in the email we’ve just sent you.',
            'example' => ['Coastal Linen', '2 payments'],
        ],
        'mkr_renewal' => [
            'body' => 'Your licence for {{1}} ends on {{2}}. You don’t need to do anything now. You’ll be asked to sign if it’s renewed.',
            'example' => ['Coastal Linen', '30 June 2027'],
        ],
        'mkr_team_renewal' => [
            'body' => 'The licence for {{1}} ends on {{2}}. Before then, renew it and pay everyone again, or take the work down.',
            'example' => ['Coastal Linen', '30 June 2027'],
        ],
    ],
];
