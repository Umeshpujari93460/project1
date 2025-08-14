# -*- coding: utf-8 -*-
import odoo
from odoo.service import security
from odoo.http import request, Response
from odoo import http
import logging
from psycopg2 import OperationalError

DELAY_KEY = "inactive_session_time_out_delay"

class CookiesRoot(http.Root):
    def get_response(self, httprequest, result, explicit_session):
        #res = super(CookiesRoot, self).get_response(httprequest, result, explicit_session)
        cr=request.env.cr
        if isinstance(result, Response) and result.is_qweb:
            try:
                result.flatten()
            except Exception as e:
                if request.db:
                    result = request.registry['ir.http']._handle_exception(e)
                else:
                    raise

        if isinstance(result, (bytes, str)):
            response = Response(result, mimetype='text/html')
        else:
            response = result
            http.Root.set_csp(self, response)

        save_session = (not request.endpoint) or request.endpoint.routing.get('save_session', True)
        if not save_session:
            return response

        if httprequest.session.should_save:
            if httprequest.session.rotate:
                self.session_store.delete(httprequest.session)
                httprequest.session.sid = self.session_store.generate_key()
                if httprequest.session.uid:
                    httprequest.session.session_token = security.compute_session_token(httprequest.session, request.env)
                httprequest.session.modified = True
            self.session_store.save(httprequest.session)
        # We must not set the cookie if the session id was specified using a http header or a GET parameter.
        # There are two reasons to this:
        # - When using one of those two means we consider that we are overriding the cookie, which means creating a new
        #   session on top of an already existing session and we don't want to create a mess with the 'normal' session
        #   (the one using the cookie). That is a special feature of the Session Javascript class.
        # - It could allow session fixation attacks.
        if not explicit_session and hasattr(response, 'set_cookie'): 
            if httprequest.session.uid:
                try:
                    cr.execute("""SELECT value
                    FROM ir_config_parameter WHERE key = 'inactive_session_time_out_delay'
                    LIMIT 1;""")
                    max_age = cr.fetchone()
                    max_age = max_age[0] if max_age else 1800
                    response.set_cookie('session_id', httprequest.session.sid, max_age=int(max_age) , httponly=True)
                except Exception as e:
                    pass
            else:
                response.set_cookie('session_id', httprequest.session.sid, max_age=90 * 24 * 60 * 60, httponly=True)
        return response 

http.Root.get_response = CookiesRoot.get_response
# http.root = CookiesRoot()