<?php

namespace App\Http\Controllers\Api;

use App\Models\FeeAccessRequest;
use App\Models\JobPerson;
use Okjt\Kit\Http\Controllers\RevisionController as KitRevisionController;
use Okjt\Kit\Revisions\Revision;

/**
 * The kit's version history, with fee and payment amounts left out for
 * anyone who may not see the job's fees (viewers who haven't been allowed).
 */
class RevisionController extends KitRevisionController
{
    private const HIDDEN = [
        'people' => JobPerson::FEE_FIELDS,
        'payments' => ['amount', 'reference'],
    ];

    protected function present(Revision $revision): array
    {
        $row = parent::present($revision);
        // Asked once per request (the controller itself can outlive one).
        $attributes = request()->attributes;
        if (! $attributes->has('sees_fees')) {
            $attributes->set('sees_fees', FeeAccessRequest::allows(request()->user()));
        }
        // Someone's M-Pesa number is never shown in the history, to anyone.
        $row['changes'] = array_values(array_filter($row['changes'], fn ($c) => $c['field'] !== 'mpesa_number'));
        $hidden = self::HIDDEN[$revision->module] ?? [];
        if ($hidden && ! $attributes->get('sees_fees')) {
            $row['changes'] = array_values(array_filter($row['changes'], fn ($c) => ! in_array($c['field'], $hidden, true)));
        }

        return $row;
    }
}
