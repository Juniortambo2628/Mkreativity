<?php

namespace App\Http\Controllers\Api;

use App\Models\FeeAccessRequest;
use Okjt\Kit\Http\Controllers\RevisionController as KitRevisionController;
use Okjt\Kit\Revisions\Revision;

/**
 * The kit's version history, with fee changes left out for anyone who may
 * not see the job's fees (viewers who haven't been allowed).
 */
class RevisionController extends KitRevisionController
{
    private const FEE_FIELDS = ['day_rate', 'usage_fee', 'total_fee'];

    protected function present(Revision $revision): array
    {
        $row = parent::present($revision);
        // Asked once per request (the controller itself can outlive one).
        $attributes = request()->attributes;
        if (! $attributes->has('sees_fees')) {
            $attributes->set('sees_fees', FeeAccessRequest::allows(request()->user()));
        }
        if ($revision->module === 'people' && ! $attributes->get('sees_fees')) {
            $row['changes'] = array_values(array_filter($row['changes'], fn ($c) => ! in_array($c['field'], self::FEE_FIELDS, true)));
        }

        return $row;
    }
}
