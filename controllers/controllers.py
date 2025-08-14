# -*- coding: utf-8 -*-
import odoo
from odoo import http, _
from odoo.http import request
from odoo.addons.web.controllers.main import ensure_db, Home
from odoo.addons.web.controllers import main
from odoo.tools import collections, ustr  # , partition, frozendict, lazy_property, image_process
import datetime
import logging
from odoo.exceptions import UserError
from odoo.addons.auth_signup.models.res_users import SignupError
import json
import urllib
import functools
from odoo.modules import get_resource_path
import base64
from odoo.addons.web.controllers.main import content_disposition, CONTENT_MAXAGE
from odoo.addons.auth_signup.models.res_partner import random_token
import werkzeug


def _get_login_redirect_url_inherit(uid, redirect=None):
    """ Decide if user requires a specific post-login redirect, e.g. for 2FA, or if they are
    fully logged and can proceed to the requested URL
    """
    if request.session.uid:  # fully logged
        user_obj = request.env['res.users'].sudo().browse(uid)
        if not user_obj.is_password_changed:
            token = random_token()
            user_obj.partner_id.sudo().write({'signup_token': token, 'signup_type': False, 'signup_expiration': False})
            return '/web/reset_password?db=' + request.session.db + '&token=' + token
        return redirect or '/web'
    # partial session (MFA)
    url = request.env(user=uid)['res.users'].browse(uid)._mfa_url()
    if not redirect:
        return url


main._get_login_redirect_url = _get_login_redirect_url_inherit


def login_and_redirect(db, login, key, redirect_url):
    request.session.authenticate(db, login, key)
    return main.set_cookie_and_redirect(redirect_url)


# Shared parameters for all login/signup flows
SIGN_UP_REQUEST_PARAMS = {'db', 'login', 'debug', 'token', 'message', 'error', 'scope', 'mode',
                          'redirect_hostname', 'email', 'name', 'partner_id',  # 'redirect',
                          'password', 'confirm_password', 'city', 'country_id', 'lang'}

_logger = logging.getLogger(__name__)


class AuthLoginHash(Home):

    @http.route('/web/reset_password', type='http', auth='public', website=True, sitemap=False)
    def web_auth_reset_password(self, *args, **kw):
        qcontext = self.get_auth_signup_qcontext()
        qcontext['values'] = {}
        qcontext['values']['current_year'] = datetime.datetime.now().year
        reg = request.env.registry
        # added to avoid brute force attack on reset password
        failures_map = getattr(reg, '_reset_password_failures', None)
        if failures_map is None:
            failures_map = reg._reset_password_failures = collections.defaultdict(lambda: (0, datetime.datetime.min))

        source = request.httprequest.remote_addr
        (failures, previous) = failures_map[source]
        (failures, __) = reg._reset_password_failures[source]
        reg._reset_password_failures[source] = (failures + 1, datetime.datetime.now())
        if not request.env['res.users']._on_login_cooldown(failures, previous):
            if not qcontext.get('token') and not qcontext.get('reset_password_enabled'):
                raise werkzeug.exceptions.NotFound()
            if 'error' not in qcontext and request.httprequest.method == 'POST':
                try:
                    if qcontext.get('token'):
                        self.do_signup(qcontext)
                        Usrobj = request.env['res.users'].sudo().search([('login', '=', qcontext['login'])])
                        Usrobj.is_password_changed = True
                        request.env.cr.commit()
                        return self.web_login(*args, **kw)
                    else:
                        login = qcontext.get('login')
                        assert login, _("No login provided.")
                        _logger.info(
                            "Password reset attempt for <%s> by user <%s> from %s",
                            login, request.env.user.login, request.httprequest.remote_addr)
                        request.env['res.users'].sudo().reset_password(login)
                        (failures, __) = reg._reset_password_failures[source]
                        qcontext['message'] = _("An email has been sent with credentials to reset your password")
                except UserError as e:
                    qcontext['error'] = e.args[0]
                    reg._reset_password_failures.pop(source, None)
                except SignupError:
                    qcontext['error'] = _("Could not reset your password")
                    reg._reset_password_failures.pop(source, None)
                    _logger.exception('error when resetting password')
                except Exception as e:
                    qcontext['error'] = str(e)
                    reg._reset_password_failures.pop(source, None)
        else:
            qcontext['error'] = 'Too Many Attempts'
            reg._reset_password_failures.pop(source, None)
        response = request.render('auth_signup.reset_password', qcontext)
        response.headers['X-Frame-Options'] = 'DENY'
        return response

    @http.route('/web/webclient/load_menus/<string:unique>', type='http', auth='user', methods=['GET'])
    def web_load_menus(self, unique):
        """
        Loads the menus for the webclient
        :param unique: this parameters is not used, but mandatory: it is used by the HTTP stack to make a unique request
        :return: the menus (including the images in Base64)
        """
        is_external_consultant = False
        empObj = request.env['employee.profile'].search([('user_id', '=', request.env.user.id)])
        if empObj and empObj.employee_type_id:
            if 'External Consultant' in empObj.employee_type_id.name:
                is_external_consultant = True
        menus = request.env["ir.ui.menu"].load_menus(request.session.debug)
        if is_external_consultant:
            if menus.get('children', False):
                for child_menu in menus.get('children'):
                    if child_menu['name'] == 'Employees':
                        child_menu['children'] = [childrens for childrens in child_menu['children'] if not ('Exit Management' in childrens['name'])]
        body = json.dumps(menus, default=ustr)
        response = request.make_response(body, [
            # this method must specify a content-type application/json instead of using the default text/html set because
            # the type of the route is set to HTTP, but the rpc is made with a get and expects JSON
            ('Content-Type', 'application/json'),
            ('Cache-Control', 'public, max-age=' + str(CONTENT_MAXAGE)),
        ])
        return response

    @http.route('/web/login', type='http', auth="public")
    def web_login(self, redirect=None, *args, **kw):
        ensure_db()
        redirect = None
        values = {k: v for k, v in request.params.items() if k in SIGN_UP_REQUEST_PARAMS}
        values['error'] = False
        values['current_year'] = datetime.datetime.now().year
        if request.httprequest.method == 'POST':
            try:
                uid = request.session.authenticate(request.session.db, request.params['login'], request.params['password'])
                UserObj = request.env['res.users'].browse(uid)
                request.params['login_success'] = True
                return http.redirect_with_hash(self._login_redirect(uid, redirect=redirect))
            except odoo.exceptions.AccessDenied as e:
                if e.args == odoo.exceptions.AccessDenied().args:
                    values['error'] = _("Invalid Username and Password")
                else:
                    values['error'] = e.args[0]
        response = request.render('hr_xploria.inherit_web_login_screen', {'values':values})
        return response

    @http.route(['/authenticatetoken'], type='http', csrf=False, auth="user")
    def authenticatetokenindex(self, req, s_action=None, db=None, **kw):
        query = dict(urllib.parse.parse_qsl(req.httprequest.query_string, keep_blank_values=True))
        login = query[b'uid']
        login = base64.b64decode(login).decode("utf-8")
        if not db:
            db = req.session.db
        req.session.single_signon = 'SSO'
        return login_and_redirect(db, login, '', redirect_url='/')


class fetch_dropdown_data(http.Controller):

    @http.route('/FetchDropdownData', type="http", auth="user")
    def GetDropdownData(self, **kw):
        model = request.env[kw.get('model')]
        # model_name=''
        # rule_env=request.env['ir.rule']
        # fields = []
        # filterBy = []
        order = None
        operator = kw.get('operator')
        offset = int(kw.get('page')) * 10
        limit = 10
        cr = request.env.cr
        # uid = request.env.uid
        # logging.info(kw.get('fields[]'))
        if str(kw.get('model')) == str("res.degree.header"):
            filterBy = kw.get('filter') or ['course_full_name']
            fields = kw.get('fields') or ['id', 'course_full_name']
        elif str(kw.get('model')) == str("employee.profile") and not (kw.get('current_field_id') in ['#email_to','#employee_candidate_filter']):
            filterBy = kw.get('filter') or ['first_name']
            fields = kw.get('fields') or ['id', 'first_name']
        elif str(kw.get('model')) == str("employee.profile") and (kw.get('current_field_id') in ['#email_to']):
            filterBy = kw.get('filter') or ['email']
            fields = kw.get('fields') or ['id', 'email']
        elif str(kw.get('model')) == str("account.fiscalyear"):
            filterBy = kw.get('filter') or ['code']
            fields = kw.get('fields') or ['id', 'code']
        else:
            filterBy = kw.get('filter') or ['name']
            fields = kw.get('fields') or ['id', 'name']
        # if isinstance(fields, str):
        #     fields = fields.split(',')
        filter = []
        bdayFilter = None
        if str(kw.get('model')) == str("res.partner") and (kw.get('current_field_id') in ['#employee_asset_equip_provider']):
            filter.append(('is_company', '=', True))

        if str(kw.get('model')) == str("res.partner") and (kw.get('current_field_id') in ['#customer_id']):
            filter.append(('is_company', '=', True))

        if str(kw.get('model')) == str("employee.profile") and not (kw.get('current_field_id') in ['#employee_candidate_filter']):
            filter.append(('is_active', '=', True))

        if kw.get('search', False):
            if str(kw.get('model')) == str("employee.profile") and (kw.get('current_field_id') in ['#email_to']):
                bdayFilter = kw.get('search', False)
            if len(filterBy) > 1:
                filter.append('|')
                for item in filterBy:
                    filter.append((item, operator, kw.get('search', False)))
            else:
                if 'dependent_value' in kw and kw.get('dependent_value', False):
                    filter.append('&')
                filter.append((filterBy[0], operator, kw.get('search', False)))

        if 'current_field_id' in kw and (kw['current_field_id'] in ['#employeeEducationSpecialization']):
            if not kw.get('dependent_value'):
                filter.append(('id', '=', False))
            else:
                if kw.get('dependent_value', False):
                    kw['dependent_value'] = request.env['res.degree.header'].search([('course_full_name', 'ilike', '%{0}%'.format(kw.get('dependent_value')))]).id
                    filter.append(('degree_id', '=', int(kw.get('dependent_value', False))))
        if 'current_field_id' in kw and (kw['current_field_id'] in ['#employee_permanent_address_state_id']):
            if not kw.get('dependent_value'):
                filter.append(('id', '=', False))
            else:
                if kw.get('dependent_value', False):
                    filter.append(('country_id', '=', int(kw.get('dependent_value', False))))

        if 'current_field_id' in kw and (kw['current_field_id'] in ['#employee_current_address_state_id']):
            if not kw.get('dependent_value'):
                filter.append(('id', '=', False))
            else:
                if kw.get('dependent_value', False):
                    filter.append(('country_id', '=', int(kw.get('dependent_value', False))))

        if 'current_field_id' in kw and (kw['current_field_id'] in ['#sales_invoice_template_id']):
            kw['dependent_value'] = request.env['email.template.category'].search([('code', 'ilike', '%Invoice%')],
                                                                                  limit=1).id
            if not kw.get('dependent_value'):
                filter.append(('id', '=', False))
            else:
                if kw.get('dependent_value', False):
                    filter.append(('category_id', '=', int(kw.get('dependent_value', False))))

        if 'current_field_id' in kw and (kw['current_field_id'] in ['#candidate_offer_letter_id']):
            kw['dependent_value'] = request.env['email.template.category'].search([('code', 'ilike', '%Offer%')],
                                                                                  limit=1).id
            if not kw.get('dependent_value'):
                filter.append(('id', '=', False))
            else:
                if kw.get('dependent_value', False):
                    filter.append(('category_id', '=', int(kw.get('dependent_value', False))))

        if 'current_field_id' in kw and (kw['current_field_id'] in ['#candidate_appointment_letter_id']):
            kw['dependent_value'] = request.env['email.template.category'].search([('code', 'ilike', '%Appointment%')],
                                                                                  limit=1).id
            if not kw.get('dependent_value'):
                filter.append(('id', '=', False))
            else:
                if kw.get('dependent_value', False):
                    filter.append(('category_id', '=', int(kw.get('dependent_value', False))))

        if kw.get('dependent_value2', False) and kw['dependent_value2']:
            if 'current_field_id' in kw and (kw['current_field_id'] in ['#employee_payslip_fiscal_year_id']):
                cr.execute("""SELECT DISTINCT fiscalyear_id FROM employee_payslip_data 
                WHERE employee_id = {0} AND status='Approved' """.format(kw['dependent_value2']))
                ids = cr.fetchall()
                filter.append(('id', 'in', ids))
            if 'current_field_id' in kw and (kw['current_field_id'] in ['#employee_payslip_fiscal_period_id']):
                cr.execute("""SELECT DISTINCT fiscalperiod_id FROM employee_payslip_data 
                WHERE employee_id = {0} AND status='Approved' """.format(kw['dependent_value2']))
                ids = cr.fetchall()
                filter.append(('id', 'in', ids))
            if 'current_field_id' in kw and (kw['current_field_id'] in ['#employee_increment_letter_fiscal_year_id']):
                cr.execute("""SELECT DISTINCT fiscalyear_id FROM employee_increment_letter_data 
                WHERE employee_id = {0} AND active = true AND status='Approved' AND type= 'Increment Letter';""".format(kw['dependent_value2']))
                ids = cr.fetchall()
                filter.append(('id', 'in', ids))

        if 'current_field_id' in kw and (kw['current_field_id'] in ['#fiscalperiod_id', '#employee_payslip_fiscal_period_id', '#employee_export_fiscal_period_id', '#employee_export_tds_fiscal_period_id']):
            if not kw.get('dependent_value'):
                filter.append(('id', '=', False))
            else:
                if kw.get('dependent_value', False):
                    filter.append(('fiscal_year_id', '=', int(kw.get('dependent_value', False))))

        if 'current_field_id' in kw and (kw['current_field_id'] in ['#impersonate_user_employee']):
            fields = ['login', 'name']
            employee_group_id = request.env['res.groups'].search([('name', '=', 'Employee')]).id
            if not kw.get('dependent_value'):
                filter.append(('id', '=', False))
            else:
                if kw.get('dependent_value', False):
                    filter.append(('groups_id', 'in', employee_group_id))
            filter.append(('company_id', '=', int(request.env.user.company_id.id)))

        if str(kw.get('model')) == str("res.country.state"):
            dep_value = int(kw.get('dependent_value'))
            if dep_value:
                filter.append(('country_id', '=', dep_value))

        if str(kw.get('model')) == str("document.type"):
            if kw.get('dependent_value2'):
                if kw.get('dependent_value2') == 'is_employee':
                    filter.append(('is_employee', '=', True))
                else:
                    filter.append(('is_candidate', '=', True))
            else:
                filter.append(('is_candidate', '=', True))

        if str(kw.get('model')) == str("res.degree.header"):
            order = 'sequence'
            limit = 10
            if not kw.get('dependent_value'):
                filter.append(('id', '=', False))
            else:
                if str(kw.get('dependent_value')) == 'Graduation':
                    filter.append(('degree_type', '=', 'Under Graduation'))
                if str(kw.get('dependent_value')) == 'Post Graduation':
                    filter.append(('degree_type', '=', 'Post Graduation'))
                if str(kw.get('dependent_value')) == 'Secondary':
                    filter.append(('degree_type', '=', 'Secondary Education'))
                if str(kw.get('dependent_value')) == 'Higher':
                    filter.append(('degree_type', '=', 'Higher Education'))
        if 'current_field_id' in kw and (kw['current_field_id'] in ['#employee_profile_bank_state']):
            if not kw.get('dependent_value'):
                filter.append(('id', '=', False))
            else:
                if kw.get('dependent_value', False):
                    filter.append(('country_id.name', '=', kw.get('dependent_value', False)))

        if str(kw.get('model')) == str("employee.profile"):# and (kw.get('current_field_id') in ['#employee_candidate_filter']):
            output = {}
            query = '''
                SELECT id as id, fullname as text ,COUNT(id) OVER() total_count
                FROM (
                    SELECT ep.id,CONCAT_WS(' ',first_name,middle_name,last_name,' (',employee_internal_id,')') as fullname
                    FROM employee_profile ep
                    JOIN employee_biometric_mapper bm ON bm.employee_id = ep.id
                    WHERE is_active = True  and bm.active = TRUE
                    UNION DISTINCT
                    SELECT cp.id,CONCAT_WS(' ',first_name,middle_name,last_name,' (',candidate_internal_id,')') as fullname
                    FROM candidate_profile cp
                    JOIN employee_biometric_mapper bm ON bm.candidate_id = cp.id
                    WHERE is_active = True  and bm.active = TRUE
                )temp
                WHERE TRUE 
            '''
            if kw.get('search', False):
                query += """ AND fullname ILIKE '{0}' """.format('%'+kw.get('search')+'%')
            query += """ ORDER  BY fullname """
            query += """  LIMIT """ + str(limit)
            query += """  OFFSET """ + str(offset)
            cr.execute(query)
            result = cr.dictfetchall()
            output['results'] = result
            try:
                output['total_count'] = result[0]['total_count']
            except:
                output['total_count'] = 0
            return json.dumps(output)

        if 'current_field_id' in kw and (kw['current_field_id'] in ['#asset_employee_select_id']):
            result = model.sudo().search(filter, limit=limit, offset=offset, order=order).read(fields)
        else:
            result = model.search(filter, limit=limit, offset=offset, order=order).read(fields)
        total_count = model.search_count(filter)
        output = {}
        temp_res = []
        if str(kw.get('model')) == str("res.degree.header"):
            for rec in result:
                temp_res.append({'id': rec['course_full_name'], "text": rec['course_full_name']})
        elif str(kw.get('model')) == str("res.specialization.details"):
            for rec in result:
                temp_res.append({'id': rec['name'], "text": rec['name']})
        elif str(kw.get('model')) == str("employee.profile") and not (kw.get('current_field_id') in ['#email_to']):
            for rec in result:
                temp_res.append({'id': rec['id'], "text": rec['first_name']})
        elif str(kw.get('model')) == str("employee.profile") and (kw.get('current_field_id') in ['#email_to']):
            if kw.get('dependent_value') == 'birthday_wish':
                todayBirthdayList = request.env[kw.get('model')].get_todays_employee_birthday_list(None)
                todayBirthdayList = todayBirthdayList[0] if todayBirthdayList else []
                if 'today_birthday_list' in todayBirthdayList and todayBirthdayList['today_birthday_list']:
                    result = todayBirthdayList['today_birthday_list']
                    if bdayFilter:
                        result = [res for res in result if bdayFilter in res['email']]
                    for rec in result:
                        temp_res.append({'id': rec['id'], "text": rec['email']})
            elif kw.get('dependent_value') == 'work_anniversary_wish':
                todayAnniversaryList = request.env[kw.get('model')].get_todays_work_anniversary(None)
                if 'today_work_anniversary_list' in todayAnniversaryList:
                    result = todayAnniversaryList['today_work_anniversary_list']
                    for rec in result:
                        temp_res.append({'id': rec['id'], "text": rec['email']})
        elif 'current_field_id' in kw and (kw['current_field_id'] in ['#impersonate_user_employee']):
            for rec in result:
                temp_res.append({'id': rec['login'], "text": rec['name']})
        elif 'current_field_id' in kw and (kw['current_field_id'] in ['#employee_profile_bank_country']):
            for rec in result:
                temp_res.append({'id': rec['name'], "text": rec['name']})
        elif 'current_field_id' in kw and (kw['current_field_id'] in ['#employee_profile_bank_state']):
            for rec in result:
                temp_res.append({'id': rec['name'], "text": rec['name']})
        elif 'current_field_id' in kw and (kw['current_field_id'] in ['#period_tree_filter']):
            for rec in result:
                temp_res.append({'id': rec['name'], "text": rec['name']})
        elif str(kw.get('model')) == str("account.fiscalyear"):
            for rec in result:
                temp_res.append({'id': rec['id'], "text": rec['code']})
        elif str(kw.get('model')) == str("invoice.terms"):
            for rec in result:
                temp_res.append({'id': rec['id'], "text": rec['name']})
        elif str(kw.get('model')) == str("office.location"):
            for rec in result:
                temp_res.append({'id': rec['name'], "text": rec['name']})
        else:
            for rec in result:
                temp_res.append({'id': rec['id'], "text": rec['name']})
        output['results'] = temp_res
        output['total_count'] = total_count
        return json.dumps(output)


class ajax_routes(http.Controller):

    @http.route('/update_user_notification_data', type='json', csrf=False)
    def update_user_notification_data(self, **kw):
        data_dict = request.jsonrequest
        data_id = data_dict.get('data_id')
        obj = request.env['user.notifications'].browse(data_id).write({'active': False})
        count = request.env['user.notifications'].search_count([('user_id', '=', request.env.uid), ('active', '=', True)])
        return {'count': count}

    @http.route('/update_employee_active_data', type='json', csrf=False, auth='user')
    def update_employee_active_data(self, **kw):
        data_dict = request.jsonrequest
        data_id = data_dict.get('data_id')
        is_active = data_dict.get('is_active')
        obj = request.env['employee.profile'].search([('id', '=', int(data_id))]).write({'is_active': is_active})
        return True

    @http.route('/update_employee_family_insurance_data', type='json', csrf=False, auth='user')
    def update_employee_family_insurance_data(self, **kw):
        data_dict = request.jsonrequest
        data_id = data_dict.get('data_id')
        is_family_insured = data_dict.get('is_family_insured')
        obj = request.env['employee.profile'].search([('id', '=', int(data_id))]).write({'is_family_insured': is_family_insured})
        return True

    @http.route('/get_leave_type_dates', type='json', csrf=False, auth='user')
    def get_leave_type_dates(self, **kw):
        data_dict = request.jsonrequest
        data_id = data_dict.get('data_id')
        obj = request.env['leave.type'].search([('id', '=', int(data_id))])
        return obj.get_dates or False

    @http.route('/hrms_paylsip_template_download', type="http", auth="user")
    def hrms_paylsip_template_download(self, **kw):
        path = request.httprequest.path[1:].split('/')
        cr = request.env.cr
        id = kw.get('id')
        model = request.env['payslip.template.data']
        obj = model.browse(int(id))
        if obj:
            filecontent = base64.b64decode(obj.data)
            filename = obj.filename
            if filecontent and filename:
                return request.make_response(filecontent, headers=[('Content-Type', 'application/xls'), ('Content-Disposition', content_disposition(filename))])

    @http.route('/hrms_tax_declaration_template_download', type="http", auth="user")
    def hrms_tax_declaration_template_download(self, **kw):
        path = request.httprequest.path[1:].split('/')
        cr = request.env.cr
        id = kw.get('id')
        model = request.env['employee.tax.declarations.template']
        obj = model.browse(int(id))
        if obj:
            filecontent = base64.b64decode(obj.data)
            filename = obj.filename
            if filecontent and filename:
                return request.make_response(filecontent, headers=[('Content-Type', 'application/xls'), ('Content-Disposition', content_disposition(filename))])

    # @http.route("/download_employee_payslip_data", type='http', auth="user", csrf=False)
    # def download_employee_payslip_report(self, **kw):
    #     cr = request.env.cr
    #     pay_slip_id=kw.get('id')
    #     filename = 'Pay Slip.pdf'
    #     filedata = request.env['employee.payslip.data'].print_pay_slip(pay_slip_id)
    #     filecontent = filedata['filecontent']
    #     filename = filedata['filename'] + ' - ' + filename
    #     filecontent = base64.b64decode(filecontent)
    #     if filecontent and filename:
    #         return request.make_response(filecontent,
    #         headers=[('Content-Type', 'application/octet-stream'),
    #                       ('Content-Disposition', content_disposition(filename))])
    #     return request.not_found()

    @http.route("/export_employee_data", type='http', auth='user', csrf=False)
    def export_employee_data(self, **kw):
        cr = request.env.cr
        data = {}
        employee_ids = kw.get('id')
        if employee_ids:
            employee_ids = employee_ids.split(',')
            employee_ids = [int(i) for i in employee_ids]
        if kw.get('fiscalyearid') and kw.get('fiscalyearid') != 'null':
            data['fiscalyearid'] = int(kw.get('fiscalyearid'))
        if kw.get('fiscalperiodid') and kw.get('fiscalperiodid') != 'null':
            data['fiscalperiodid'] = int(kw.get('fiscalperiodid'))
        if kw.get('data_type') and kw.get('data_type') != 'null':
            data['data_type'] = kw.get('data_type')
        if kw.get('format_type') and kw.get('format_type') != 'null':
            data['format_type'] = kw.get('format_type')
        if data['format_type'] == 'Old':
            filedata = request.env['employee.profile'].download_employee_export_file(employee_ids, data)
        else:
            filedata = request.env['employee.profile'].download_employee_new_export_file(employee_ids, data)
        filecontent = filedata['filecontent']
        filename = filedata['filename']
        filecontent = base64.b64decode(filecontent)
        if filecontent and filename:
            return request.make_response(filecontent, headers=[('Content-Type', 'application/octet-stream'), ('Content-Disposition', content_disposition(filename))])
        return request.not_found()

    @http.route("/download_employee_tds_file", type='http', auth='user', csrf=False)
    def download_employee_tds_file(self, **kw):
        cr = request.env.cr
        data = {}
        employee_ids = kw.get('id')
        if employee_ids:
            employee_ids = employee_ids.split(',')
            employee_ids = [int(i) for i in employee_ids]
        if kw.get('fiscalyearid') and kw.get('fiscalyearid') != 'null':
            data['fiscalyearid'] = int(kw.get('fiscalyearid'))
        if kw.get('fiscalperiodid') and kw.get('fiscalperiodid') != 'null':
            data['fiscalperiodid'] = int(kw.get('fiscalperiodid'))
        if kw.get('data_type') and kw.get('data_type') != 'null':
            data['data_type'] = kw.get('data_type')
        filedata = request.env['employee.profile'].download_employee_tds_file(employee_ids, data)
        filecontent = filedata['filecontent']
        filename = filedata['filename']
        filecontent = base64.b64decode(filecontent)
        if filecontent and filename:
            return request.make_response(filecontent, headers=[('Content-Type', 'application/octet-stream'), ('Content-Disposition', content_disposition(filename))])
        return request.not_found()

    @http.route('/download_employee_fiscal_year_payslips_data', type='http', auth="user", csrf=False)
    def download_employee_fiscal_year_payslips_data(self, **kw):
        cr = request.env.cr
        fiscalyearid = kw.get('fiscalyearid')
        periodid = kw.get('periodid')
        employee_id = kw.get('employee_id')
        filename = 'Employee Payslip.pdf'
        payslip_id = request.env['employee.payslip.data'].search([('employee_id', '=', int(employee_id)), ('fiscalyear_id','=',int(fiscalyearid)), ('fiscalperiod_id', '=', int(periodid)), ('status', '=', 'Approved')]).ids
        if payslip_id:
            filedata = request.env['employee.payslip.data'].download_payslips_file(payslip_id)
            filecontent = filedata['filecontent']
            filename = filedata['filename']
            filecontent = base64.b64decode(filecontent)
            if filecontent and filename:
                return request.make_response(filecontent, headers=[('Content-Type', 'application/octet-stream'), ('Content-Disposition', content_disposition(filename))])
        return request.not_found()

    @http.route('/download_employee_fiscal_year_increment_letter_data', type='http', auth="user", csrf=False)
    def download_employee_fiscal_year_increment_letter_data(self, **kw):
        fiscalyearid = kw.get('fiscalyearid')
        employee_id = kw.get('employee_id')
        increment_letter_id = request.env['employee.increment.letter.data'].search([('employee_id', '=', int(employee_id)), ('fiscalyear_id', '=', int(fiscalyearid)), ('status', '=', 'Approved'), ('type', '=', 'Increment Letter')], order='effective_date DESC', limit=1).ids
        if increment_letter_id:
            filedata = request.env['employee.increment.letter.data'].download_increment_letters_file(increment_letter_id)
            filecontent = filedata['filecontent']
            filename = filedata['filename']
            filecontent = base64.b64decode(filecontent)
            if filecontent and filename:
                return request.make_response(filecontent, headers=[('Content-Type', 'application/octet-stream'), ('Content-Disposition', content_disposition(filename))])
        return request.not_found()

    @http.route('/download_filtered_reimbursement_data', type='http', auth="user", csrf=False)
    def download_filtered_reimbursement_data(self, **kw):
        filter_dict = kw.get('filter_dict')
        filter_dict = json.loads(filter_dict)
        filedata = request.env['employee.reimbursement.details'].download_filtered_reimbursement_data(filter_dict)
        filecontent = filedata['filecontent']
        filename = filedata['filename']
        filecontent = base64.b64decode(filecontent)
        if filecontent and filename:
            return request.make_response(filecontent, headers=[('Content-Type', 'application/octet-stream'), ('Content-Disposition', content_disposition(filename))])
        return request.not_found()

    @http.route('/download_approved_reimbursement_data', type='http', auth="user", csrf=False)
    def download_approved_reimbursement_data(self, **kw):
        period_id = kw.get('period_id')
        filedata = request.env['employee.reimbursement.details'].download_approved_reimbursement_data(period_id)
        filecontent = filedata['filecontent']
        filename = filedata['filename']
        filecontent = base64.b64decode(filecontent)
        if filecontent and filename:
            return request.make_response(filecontent, headers=[('Content-Type', 'application/octet-stream'), ('Content-Disposition', content_disposition(filename))])
        return request.not_found()

    @http.route('/download_approved_reimbursement_fiscal_data', type='http', auth="user", csrf=False)
    def download_approved_reimbursement_fiscal_data(self, **kw):
        year_id = kw.get('year_id')
        filedata = request.env['employee.reimbursement.details'].download_approved_reimbursement_fiscal_data(year_id)
        filecontent = filedata['filecontent']
        filename = filedata['filename']
        filecontent = base64.b64decode(filecontent)
        if filecontent and filename:
            return request.make_response(filecontent, headers=[('Content-Type', 'application/octet-stream'), ('Content-Disposition', content_disposition(filename))])
        return request.not_found()

    @http.route('/download_employee_payslips_data', type='http', auth="user", csrf=False)
    def download_employee_payslips_data(self, **kw):
        cr = request.env.cr
        payslip_ids = kw.get('id')
        payslip_ids = payslip_ids.split(',')
        payslip_ids = [int(i) for i in payslip_ids]
        filename = 'Employee Payslip.pdf'
        filedata = request.env['employee.payslip.data'].download_payslips_file(payslip_ids)
        filecontent = filedata['filecontent']
        filename = filedata['filename']
        filecontent = base64.b64decode(filecontent)
        if filecontent and filename:
            return request.make_response(filecontent, headers=[('Content-Type', 'application/octet-stream'), ('Content-Disposition', content_disposition(filename))])
        return request.not_found()

    @http.route('/download_latest_employee_payslips_data', type='http', auth="user", csrf=False)
    def download_latest_employee_payslips_data(self, **kw):
        cr = request.env.cr
        employee_id = kw.get('employee_id')
        payslip_id = request.env['employee.payslip.data'].search([('employee_id', '=', int(employee_id)), ('status', '=', 'Approved')], order="id DESC", limit=1).ids
        filename = 'Employee Payslip.pdf'
        filedata = request.env['employee.payslip.data'].download_payslips_file(payslip_id)
        filecontent = filedata['filecontent']
        filename = filedata['filename']
        filecontent = base64.b64decode(filecontent)
        if filecontent and filename:
            return request.make_response(filecontent, headers=[('Content-Type', 'application/octet-stream'), ('Content-Disposition', content_disposition(filename))])
        return request.not_found()

    @http.route('/download_employee_form16_data', type='http', auth="user", csrf=False)
    def download_employee_form16_data(self, **kw):
        cr = request.env.cr
        form16_ids = kw.get('id')
        form16_ids = form16_ids.split(',')
        form16_ids = [int(i) for i in form16_ids]
        filedata = request.env['employee.form16.details'].download_form16_file(form16_ids)
        filecontent = filedata['filecontent']
        filename = filedata['filename']
        filecontent = base64.b64decode(filecontent)
        if filecontent and filename:
            return request.make_response(filecontent, headers=[('Content-Type', 'application/octet-stream'), ('Content-Disposition', content_disposition(filename))])
        return request.not_found()

    @http.route('/download_employee_import_asset_template', type='http', auth='user', csrf=False)
    def download_employee_import_asset_template(self, **kw):
        obj = request.env['asset.equipments'].download_employee_import_asset_template()
        if obj:
            filecontent = base64.b64decode(obj)
            filename = 'Asset Import Format.xlsx'
            if filecontent and filename:
                return request.make_response(filecontent, headers=[('Content-Type', 'application/octet-stream'), ('Content-Disposition', content_disposition(filename))])
        return request.not_found()

    @http.route('/download_employee_increment_letter_template', type='http', auth='user', csrf=False)
    def download_employee_increment_letter_template(self, **kw):
        obj = request.env['employee.increment.letter.data'].download_employee_increment_letter_template(kw)
        if obj:
            filecontent = base64.b64decode(obj)
            filename = 'Increment Letter Format.xlsx'
            if filecontent and filename:
                return request.make_response(filecontent, headers=[('Content-Type', 'application/octet-stream'), ('Content-Disposition', content_disposition(filename))])
        return request.not_found()

    @http.route('/download_employee_bulk_update_template', type='http', auth='user', csrf=False)
    def download_employee_bulk_update_template(self, **kw):
        obj = request.env['employee.profile'].download_employee_bulk_update_template()
        if obj:
            filecontent = base64.b64decode(obj)
            filename = 'Employee Bulk Update Template.xlsx'
            if filecontent and filename:
                return request.make_response(filecontent, headers=[('Content-Type', 'application/octet-stream'), ('Content-Disposition', content_disposition(filename))])
        return request.not_found()

    @http.route('/download_employee_insurance_data', type='http', auth='user', csrf=False)
    def download_employee_insurance_data(self, **kw):
        obj = request.env['attachment.data'].browse(int(kw['id']))
        if obj:
            filecontent = base64.b64decode(obj.file_data)
            filename = 'Employee Insurance Data.xlsx'
            if filecontent and filename:
                return request.make_response(filecontent, headers=[('Content-Type', 'application/octet-stream'), ('Content-Disposition', content_disposition(filename))])
        return request.not_found()

    @http.route('/download_employee_increment_letter_data', type='http', auth="user", csrf=False)
    def download_employee_increment_letter_data(self, **kw):
        cr = request.env.cr
        increment_letter_ids = kw.get('id')
        increment_letter_ids = increment_letter_ids.split(',')
        increment_letter_ids = [int(i) for i in increment_letter_ids]
        filedata = request.env['employee.increment.letter.data'].download_increment_letters_file(increment_letter_ids)
        filecontent = filedata['filecontent']
        filename = filedata['filename']
        filecontent = base64.b64decode(filecontent)
        if filecontent and filename:
            return request.make_response(filecontent, headers=[('Content-Type', 'application/octet-stream'), ('Content-Disposition', content_disposition(filename))])
        return request.not_found()

    @http.route('/download_employee_supporting_document_data', type='http', auth="user", csrf=False)
    def download_employee_supporting_document_data(self, **kw):
        cr = request.env.cr
        supporting_document_id = kw.get('id')
        is_candidate_document_download = kw.get('is_candidate')
        filedata = {}
        if not is_candidate_document_download == 'true':
            filedata = request.env['employee.supporting.documents'].download_document_file_data(supporting_document_id)
        else:
            filedata = request.env['candidate.supporting.documents'].download_document_file_data(supporting_document_id)
        filecontent = filedata['filecontent']
        filename = filedata['filename'] if 'filename' in filedata and filedata['filename'] else False
        filecontent = base64.b64decode(filecontent)
        if filecontent and filename:
            return request.make_response(filecontent, headers=[('Content-Type', 'application/octet-stream'), ('Content-Disposition', content_disposition(filename))])
        return request.not_found()

    @http.route('/download_offer_letter', type='http', auth="user", csrf=False)
    def download_offer_letter(self, **kw):
        cr = request.env.cr
        offer_letter_id = kw.get('id')
        filedata = request.env['candidate.offer.letter'].download_candidate_offer_letter(offer_letter_id)
        filecontent = filedata['filecontent']
        filename = filedata['filename'] if 'filename' in filedata and filedata['filename'] else False
        filecontent = base64.b64decode(filecontent)
        if filecontent and filename:
            return request.make_response(filecontent, headers=[('Content-Type', 'application/octet-stream'), ('Content-Disposition', content_disposition(filename))])
        return request.not_found()

    @http.route('/download_appointment_letter', type='http', auth="user", csrf=False)
    def download_appointment_letter(self, **kw):
        cr = request.env.cr
        appointment_letter_id = kw.get('id')
        filedata = request.env['candidate.appointment.letter'].download_candidate_appointment_letter(appointment_letter_id)
        filecontent = filedata['filecontent']
        filename = filedata['filename'] if 'filename' in filedata and filedata['filename'] else False
        filecontent = base64.b64decode(filecontent)
        if filecontent and filename:
            return request.make_response(filecontent, headers=[('Content-Type', 'application/octet-stream'), ('Content-Disposition', content_disposition(filename))])
        return request.not_found()

    @http.route(['/doc/content', '/doc/content/<string:xmlid>', '/doc/content/<string:xmlid>/<string:filename>', '/doc/content/<int:id>', '/doc/content/<int:id>/<string:filename>', '/doc/content/<int:id>-<string:unique>', '/doc/content/<int:id>-<string:unique>/<string:filename>', '/doc/content/<int:id>-<string:unique>/<path:extra>/<string:filename>', '/doc/content/<string:model>/<int:id>/<string:field>', '/doc/content/<string:model>/<int:id>/<string:field>/<string:filename>'], type='http', auth="user")
    def content_common(self, xmlid=None, model='ir.attachment', id=None, field='datas', filename=None, filename_field='name', unique=None, mimetype=None, download=None, data=None, token=None, access_token=None, **kw):
        if filename and 'assets_common' not in filename and 'assets_frontend' not in filename:
            if request.env.user.id == request.env.ref('base.public_user').id:
                return request.env['ir.http']._response_by_status(400, [], None)
            else:
                pass
        status, headers, content = request.env['ir.http'].sudo().binary_content(xmlid=xmlid, model=model, id=id, field=field, unique=unique, filename=filename, filename_field=filename_field, download=download, mimetype=mimetype, access_token=access_token)
        if status != 200:
            return request.env['ir.http']._response_by_status(status, headers, content)
        else:
            content_base64 = base64.b64decode(content)
            headers.append(('Content-Length', len(content_base64)))
            response = request.make_response(content_base64, headers)
        if token:
            response.set_cookie('fileToken', token)
        return response

    @http.route('/download_important_contact_document', type='http', auth="user", csrf=False)
    def download_important_contact_document(self, **kw):
        cr = request.env.cr
        important_contact_id = kw.get('id')
        filedata = request.env['company.important.contacts'].download_important_contact_document(important_contact_id)
        filecontent = filedata['filecontent']
        filename = filedata['filename'] if 'filename' in filedata and filedata['filename'] else False
        filecontent = base64.b64decode(filecontent)
        if filecontent and filename:
            return request.make_response(filecontent, headers=[('Content-Type', 'application/octet-stream'), ('Content-Disposition', content_disposition(filename))])
        return request.not_found()


class Binary(http.Controller):
    @http.route([
        '/web/binary/company_logo',
        '/logo',
        '/logo.png',
    ], type='http', auth="none", cors="*")
    def company_logo(self, dbname=None, **kw):
        imgname = 'WeXploriaLogo'
        imgext = '.png'
        placeholder = functools.partial(get_resource_path, 'hr_xploria', 'static', 'src', 'img')
        response = http.send_file(placeholder(imgname + imgext))
        return response

    @http.route(['/web/base64content', '/web/base64content/<path:contentbase64>'], type='http', auth="none", cors="*")
    def web_base64content(self, contentbase64=None, **kw):
        headers = []
        if contentbase64:
            contentbase64 = base64.b64decode(contentbase64)
            headers.append(('Content-Length', len(contentbase64)))
            response = request.make_response(contentbase64, headers)
            return response
        else:
            return request.not_found()

    @http.route(['/download_reimbursement_file/<string:id>'], type="http", auth="none", cors="*")
    def web_base64content(self, id=None, **kw):
        if id:
            base64_bytes = id.encode('ascii')
            message_bytes = base64.b64decode(base64_bytes)
            reimbursement_id = message_bytes.decode('ascii')
            reimbursement_obj = request.env['employee.reimbursement.details'].sudo().browse(int(reimbursement_id))
            if reimbursement_obj:
                return request.make_response(base64.b64decode(reimbursement_obj.bill_attachment_file), headers=[('Content-Type', 'application/octet-stream'), ('Content-Disposition', content_disposition(reimbursement_obj.bill_attachment_file_name))])
        return request.not_found()

    #res_clients

    # @http.route('/res_clients/get_client_datas', type='http', auth='user')
    # def get_client_datas(self, **kwargs):
    #     status_filter = kwargs.get('status_filter')
    #     domain = []
    #     if status_filter == 'active':
    #         domain = [('is_active', '=', True)]
    #     elif status_filter == 'inactive':
    #         domain = [('is_active', '=', False)]
    #
    #     clients = request.env['res.clients'].sudo().search_read(domain, [
    #         'name', 'is_active', 'company_id', 'industry_id', 'payment_term_days'
    #     ])
    #
    #     return request.make_response(json.dumps(clients), headers=[('Content-Type', 'application/json')])
